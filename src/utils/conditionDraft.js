/*
 * Licensed to the Apache Software Foundation (ASF) under one or more
 * contributor license agreements.  See the NOTICE file distributed with
 * this work for additional information regarding copyright ownership.
 * The ASF licenses this file to You under the Apache License, Version 2.0
 * (the "License"); you may not use this file except in compliance with
 * the License.  You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { isAsciiText } from "./requestSample";

// Turns a normalized request sample into selector/rule condition drafts.
// Only path and method are selected by default; a single request sample does
// not establish routing intent for anything else.

const IGNORED_HEADERS = [
  "host",
  "content-length",
  "content-type",
  "connection",
  "accept",
  "accept-encoding",
  "accept-language",
  "user-agent",
  "origin",
  "referer",
  "te",
  "transfer-encoding",
  "upgrade",
];

const SENSITIVE_NAMES = [
  "authorization",
  "proxy-authorization",
  "cookie",
  "set-cookie",
  "x-api-key",
  "api-key",
  "x-auth-token",
  "x-request-id",
  "x-correlation-id",
  "x-trace-id",
  "date",
  "expires",
  "if-modified-since",
  "if-none-match",
];

function isSensitive(name) {
  return SENSITIVE_NAMES.indexOf(name.toLowerCase()) !== -1;
}

function condition(paramType, paramName, paramValue) {
  return {
    paramType,
    operator: paramValue === "" ? "isBlank" : "=",
    paramName,
    paramValue,
  };
}

function pathConditions(path) {
  const exact = condition("uri", "/", path);
  const options = [exact];
  const lastSlash = path.lastIndexOf("/");
  // Keep a literal directory prefix. Pattern matchers interpret escapes,
  // wildcards and empty segments differently from raw URI equality.
  if (
    lastSlash <= 0 ||
    !path.startsWith("/") ||
    /[^A-Za-z0-9._~/-]/.test(path) ||
    path.includes("//") ||
    /\/\.{1,2}(\/|$)/.test(path)
  ) {
    return options;
  }
  const directory = path.slice(0, lastSlash + 1);
  if (!path.endsWith("/")) {
    options.push({
      ...exact,
      operator: "pathPattern",
      paramValue: `${directory}{id}`,
    });
  }
  options.push({ ...exact, operator: "match", paramValue: `${directory}**` });
  return options;
}

export function buildConditionDrafts(request) {
  const drafts = [];
  if (!request) {
    return drafts;
  }

  if (request.path) {
    const pathOptions = pathConditions(request.path);
    drafts.push({
      key: "path",
      selected: true,
      sensitive: false,
      condition: pathOptions[0],
      pathOptions,
    });
  }

  if (request.method) {
    drafts.push({
      key: "method",
      selected: true,
      sensitive: false,
      condition: condition("req_method", "/", request.method),
    });
  }

  const headers = request.headers || [];
  // An explicit empty domainHost prevents falling back to the target authority.
  const domainHost = request.domainHost ?? request.host;
  if (domainHost && isAsciiText(domainHost)) {
    drafts.push({
      key: "domain",
      selected: false,
      sensitive: false,
      condition: condition("domain", "/", domainHost),
    });
  }

  const headerNames = new Set();
  headers.forEach((header, index) => {
    const name = header.name.toLowerCase();
    // The gateway looks up header names case-insensitively and reads the first value.
    if (
      IGNORED_HEADERS.indexOf(name) !== -1 ||
      headerNames.has(name) ||
      (name === "cookie" && request.hasCookieFile)
    ) {
      return;
    }
    headerNames.add(name);
    // A pasted sample does not tell us how the gateway decodes non-ASCII header bytes.
    if (!isAsciiText(header.value)) {
      return;
    }
    drafts.push({
      key: `header:${index}`,
      selected: false,
      sensitive: isSensitive(header.name),
      condition: condition("header", header.name, header.value),
    });
  });

  const queryNames = new Set();
  (request.query || []).forEach((item, index) => {
    // The gateway reads query parameters with getFirst, so later values
    // cannot form separate matching conditions for the same request.
    if (queryNames.has(item.name)) {
      return;
    }
    queryNames.add(item.name);
    drafts.push({
      key: `query:${index}`,
      selected: false,
      sensitive: isSensitive(item.name),
      condition: condition("query", item.name, item.value),
    });
  });

  (request.cookies || []).forEach((item, index) => {
    drafts.push({
      key: `cookie:${index}`,
      selected: false,
      sensitive: true,
      condition: condition("cookie", item.name, item.value),
    });
  });

  return dedupe(drafts);
}

function conditionKey({ paramType, operator, paramName, paramValue }) {
  return JSON.stringify([paramType, operator, paramName, paramValue]);
}

function storedConditionKey({
  paramType,
  operator: storedOperator,
  paramName,
  paramValue,
}) {
  const operator = storedOperator === "equals" ? "=" : storedOperator;
  const uriPattern =
    paramType === "uri" && ["pathPattern", "match"].includes(operator);
  let name = paramName;
  if (
    uriPattern ||
    (operator === "=" && ["uri", "req_method", "domain"].includes(paramType))
  ) {
    // These built-in extractors ignore the placeholder name.
    name = "/";
  } else if (paramType === "header" && typeof paramName === "string") {
    name = paramName.replace(/[A-Z]/g, (letter) => letter.toLowerCase());
  }
  // The gateway evaluates isBlank against the request value alone.
  let value = operator === "isBlank" ? "" : paramValue;
  if ((operator === "=" || uriPattern) && typeof paramValue === "string") {
    // Admin and the URI pattern matchers use Java's trim(), which keeps NBSP.
    value = paramValue.replace(
      // eslint-disable-next-line no-control-regex
      /^[\u0000-\u0020]+|[\u0000-\u0020]+$/g,
      "",
    );
  }
  return conditionKey({
    paramType,
    operator,
    paramName: name,
    paramValue: value,
  });
}

function dedupe(drafts) {
  const seen = new Set();
  return drafts.filter((item) => {
    const key = conditionKey(item.condition);
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

export function toConditions(drafts, keys) {
  return (drafts || [])
    .filter((item) => keys.indexOf(item.key) !== -1)
    .map((item) => item.condition);
}

export const FIXED_PARAM_TYPES = ["uri", "host", "ip", "req_method", "domain"];

// A single untouched default condition carries no routing decision, so an
// import replaces it instead of adding an incomplete row next to it.
export function mergeConditions(existing, additions) {
  const current = existing || [];
  const untouched =
    current.length === 1 &&
    current[0].paramType === "uri" &&
    current[0].operator === "pathPattern" &&
    current[0].paramName === "/" &&
    !current[0].paramValue;
  const merged = untouched ? [] : current.slice();
  const seen = new Set(merged.map(storedConditionKey));
  (additions || []).forEach((item) => {
    const key = storedConditionKey(item);
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(item);
    }
  });
  return merged;
}
