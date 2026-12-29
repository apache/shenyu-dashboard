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

import {
  buildConditionDrafts,
  FIXED_PARAM_TYPES,
  mergeConditions,
  toConditions,
} from "./conditionDraft";

const request = {
  method: "GET",
  path: "/orders/123",
  host: "api.example.com",
  query: [{ name: "tenant", value: "gray" }],
  headers: [{ name: "X-Version", value: "v2" }],
  cookies: [],
};

it("selects only exact path and method by default", () => {
  const drafts = buildConditionDrafts(request);
  expect(
    drafts.filter((item) => item.selected).map((item) => item.key),
  ).toEqual(["path", "method"]);
});

it("uses the legacy condition shape and exact path operator", () => {
  const drafts = buildConditionDrafts(request);
  expect(drafts[0].condition).toEqual({
    paramType: "uri",
    operator: "=",
    paramName: "/",
    paramValue: "/orders/123",
  });
  expect(drafts[1].condition).toEqual({
    paramType: "req_method",
    operator: "=",
    paramName: "/",
    paramValue: "GET",
  });
});

it.each([
  "/",
  "/orders",
  "/orders//123",
  "/../123",
  "/a/./b",
  "/orders/*",
  "/orders/{id}",
  "/a;b/123",
  "/a%2Fb/123",
  "/orders/%2F",
])("only offers the literal path for %s", (path) => {
  const [draft] = buildConditionDrafts({ path });
  expect(draft.pathOptions).toEqual([
    { paramType: "uri", operator: "=", paramName: "/", paramValue: path },
  ]);
});

it("only varies the final segment and keeps a trailing slash as a directory", () => {
  const [file] = buildConditionDrafts({ path: "/v1.0/orders/123" });
  expect(file.pathOptions.map((option) => option.paramValue)).toEqual([
    "/v1.0/orders/123",
    "/v1.0/orders/{id}",
    "/v1.0/orders/**",
  ]);
  const [directory] = buildConditionDrafts({ path: "/orders/" });
  expect(directory.pathOptions.map((option) => option.paramValue)).toEqual([
    "/orders/",
    "/orders/**",
  ]);
});

it("offers host, header and query as unselected drafts", () => {
  const drafts = buildConditionDrafts(request);
  const domain = drafts.find((item) => item.key === "domain");
  const header = drafts.find((item) => item.key === "header:0");
  const query = drafts.find((item) => item.key === "query:0");
  expect(domain.condition.paramType).toBe("domain");
  expect(header.condition).toEqual({
    paramType: "header",
    operator: "=",
    paramName: "X-Version",
    paramValue: "v2",
  });
  expect(query.condition).toEqual({
    paramType: "query",
    operator: "=",
    paramName: "tenant",
    paramValue: "gray",
  });
  expect([domain.selected, header.selected, query.selected]).toEqual([
    false,
    false,
    false,
  ]);
});

it("marks credentials and identifiers as sensitive without preselecting them", () => {
  const drafts = buildConditionDrafts({
    ...request,
    headers: [
      { name: "Authorization", value: "Bearer token" },
      { name: "X-Request-Id", value: "abc" },
      { name: "X-Tenant", value: "acme" },
    ],
    cookies: [{ name: "session", value: "s1" }],
  });
  const byName = (name) =>
    drafts.find(
      (item) =>
        item.condition.paramType === "header" &&
        item.condition.paramName === name,
    );
  expect(byName("Authorization").sensitive).toBe(true);
  expect(byName("X-Request-Id").sensitive).toBe(true);
  expect(byName("X-Tenant").sensitive).toBe(false);
  expect(drafts.find((item) => item.key === "cookie:0").sensitive).toBe(true);
  expect(drafts.filter((item) => item.selected)).toHaveLength(2);
});

it("ignores headers that are not routing conditions", () => {
  const drafts = buildConditionDrafts({
    ...request,
    headers: [
      { name: "Host", value: "api.example.com" },
      { name: "Content-Type", value: "application/json" },
      { name: "Accept", value: "*/*" },
      { name: "User-Agent", value: "curl/8" },
    ],
  });
  expect(drafts.filter((item) => item.key.indexOf("header:") === 0)).toEqual(
    [],
  );
});

it("uses isBlank for a condition without a value", () => {
  const drafts = buildConditionDrafts({
    ...request,
    headers: [{ name: "X-Empty", value: "" }],
  });
  const header = drafts.find((item) => item.key === "header:0");
  expect(header.condition.operator).toBe("isBlank");
  expect(header.condition.paramValue).toBe("");
});

it("keeps the raw encoded path instead of translating it", () => {
  const drafts = buildConditionDrafts({ ...request, path: "/a%2Fb" });
  expect(drafts[0].condition.paramValue).toBe("/a%2Fb");
});

it.each(["/orders/*", "/orders/{id}", "/orders/**"])(
  "keeps pattern characters literal in the exact path %s",
  (path) => {
    const drafts = buildConditionDrafts({ ...request, path });
    expect(drafts[0].condition).toEqual({
      paramType: "uri",
      operator: "=",
      paramName: "/",
      paramValue: path,
    });
  },
);

it("drops redundant conditions and keeps only the first query value", () => {
  const drafts = buildConditionDrafts({
    ...request,
    headers: [
      { name: "X-A", value: "1" },
      { name: "X-A", value: "1" },
    ],
    query: [
      { name: "id", value: "1" },
      { name: "id", value: "1" },
      { name: "id", value: "2" },
    ],
  });
  const headers = drafts.filter((item) => item.key.indexOf("header:") === 0);
  const queries = drafts.filter((item) => item.key.indexOf("query:") === 0);
  expect(headers).toHaveLength(1);
  expect(queries.map((item) => item.condition.paramValue)).toEqual(["1"]);
});

it("keeps a blank first query value and handles special query names", () => {
  const drafts = buildConditionDrafts({
    ...request,
    query: [
      { name: "id", value: "" },
      { name: "id", value: "2" },
      { name: "__proto__", value: "first" },
      { name: "__proto__", value: "second" },
    ],
  });
  const queries = drafts.filter((item) => item.condition.paramType === "query");
  expect(queries.map((item) => item.condition)).toEqual([
    {
      paramType: "query",
      operator: "isBlank",
      paramName: "id",
      paramValue: "",
    },
    {
      paramType: "query",
      operator: "=",
      paramName: "__proto__",
      paramValue: "first",
    },
  ]);
  expect(queries.every((item) => !item.selected)).toBe(true);
});

it("returns an empty draft for a missing request", () => {
  expect(buildConditionDrafts(null)).toEqual([]);
});

it("converts only the selected keys", () => {
  const drafts = buildConditionDrafts(request);
  const draft = (key) => drafts.find((item) => item.key === key);
  expect(toConditions(drafts, ["path", "query:0"])).toEqual([
    draft("path").condition,
    draft("query:0").condition,
  ]);
  expect(toConditions(drafts, [])).toEqual([]);
});

it("replaces a single untouched default condition", () => {
  const untouched = {
    paramType: "uri",
    operator: "pathPattern",
    paramName: "/",
    paramValue: "",
  };
  const additions = toConditions(buildConditionDrafts(request), ["path"]);
  expect(mergeConditions([untouched], additions)).toEqual(additions);
});

it("appends to existing conditions without changing them", () => {
  const existing = [
    { paramType: "header", operator: "=", paramName: "X-A", paramValue: "1" },
  ];
  const additions = toConditions(buildConditionDrafts(request), ["method"]);
  const merged = mergeConditions(existing, additions);
  expect(merged).toHaveLength(2);
  expect(merged[0]).toBe(existing[0]);
  expect(merged[1]).toEqual(additions[0]);
});

it("compares all four condition fields and leaves existing rows in place", () => {
  const condition = {
    paramType: "query",
    operator: "=",
    paramName: "tenant",
    paramValue: "gray",
  };
  const existing = [condition, { ...condition, id: "saved-duplicate" }];
  const distinct = [
    { ...condition, paramType: "header" },
    { ...condition, operator: "match" },
    { ...condition, paramName: "region" },
    { ...condition, paramValue: "blue" },
  ];
  const additions = [{ ...condition }, ...distinct, { ...distinct[0] }];
  expect(mergeConditions(existing, additions)).toEqual([
    ...existing,
    ...distinct,
  ]);
});

it("folds ASCII header names without folding other condition fields", () => {
  const header = {
    paramType: "header",
    operator: "=",
    paramName: "X-Version",
    paramValue: "v2",
  };
  const legacyHeader = { ...header, paramName: "X-\u212a" };
  const query = { ...header, paramType: "query", paramName: "Tenant" };
  const cookie = { ...header, paramType: "cookie", paramName: "Session" };
  const saved = { ...header, id: "saved-header" };
  const existing = [saved, legacyHeader, query, cookie];
  const lowerCaseHeader = { ...header, paramName: "x-version" };
  const distinct = [
    { ...lowerCaseHeader, paramValue: "V2" },
    { ...lowerCaseHeader, operator: "match" },
    { ...lowerCaseHeader, paramName: "x-k" },
    { ...query, paramName: "tenant" },
    { ...cookie, paramName: "session" },
  ];
  const merged = mergeConditions(existing, [lowerCaseHeader, ...distinct]);
  expect(merged).toEqual([...existing, ...distinct]);
  expect(merged[0]).toBe(saved);
});

it("ignores the hidden value only when comparing isBlank conditions", () => {
  const saved = {
    id: "saved-blank",
    paramType: "query",
    operator: "isBlank",
    paramName: "tenant",
    paramValue: "previous value",
  };
  const blank = {
    paramType: "query",
    operator: "isBlank",
    paramName: "tenant",
    paramValue: "",
  };
  const different = [
    { ...blank, paramName: "Tenant" },
    { ...blank, paramType: "cookie" },
    { ...blank, operator: "=", paramValue: saved.paramValue },
  ];
  const merged = mergeConditions([saved], [blank, ...different]);
  expect(merged).toEqual([saved, ...different]);
  expect(merged[0]).toBe(saved);
});

it("compares exact URI conditions by path despite different stored names", () => {
  const exact = {
    paramType: "uri",
    operator: "=",
    paramName: "/",
    paramValue: "/orders/123",
  };
  const saved = { ...exact, id: "saved-path", paramName: "path" };
  const pattern = {
    ...saved,
    id: "saved-pattern",
    operator: "pathPattern",
  };
  const differentCase = { ...exact, paramValue: "/Orders/123" };
  const merged = mergeConditions([saved, pattern], [exact, differentCase]);
  expect(merged).toEqual([saved, pattern, differentCase]);
  expect(merged[0]).toBe(saved);
  expect(mergeConditions([pattern], [exact])).toEqual([pattern, exact]);
});

it.each(["pathPattern", "match"])(
  "reuses a stored %s URI with a different placeholder",
  (operator) => {
    const [draft] = buildConditionDrafts(request);
    const option = draft.pathOptions.find((item) => item.operator === operator);
    const stored = {
      ...option,
      id: "saved",
      paramName: "path",
      paramValue: ` ${option.paramValue} `,
    };
    expect(mergeConditions([stored], [option, draft.condition])).toEqual([
      stored,
      draft.condition,
    ]);
  },
);

it("skips equality values that Admin saves identically", () => {
  const saved = {
    paramType: "query",
    operator: "=",
    paramName: "tenant",
    paramValue: "gray",
  };
  const savedPattern = { ...saved, operator: "match" };
  const different = [
    { ...saved, paramValue: "\u00a0gray\u00a0" },
    { ...savedPattern, paramValue: " gray " },
  ];
  const padded = { ...saved, paramValue: " \tgray " };
  expect(
    mergeConditions([saved, savedPattern], [padded, ...different]),
  ).toEqual([saved, savedPattern, ...different]);
});

it("keeps distinct conditions when a query name or value contains a null character", () => {
  const query = [
    { name: "tenant\u0000region", value: "gray" },
    { name: "tenant", value: "region\u0000gray" },
  ];
  const drafts = buildConditionDrafts({ ...request, query });
  const first = toConditions(drafts, ["query:0"]);
  const second = toConditions(drafts, ["query:1"]);
  expect(first).toHaveLength(1);
  expect(second).toHaveLength(1);
  expect(mergeConditions(first, second)).toEqual([...first, ...second]);
});

it("keeps a real uri condition instead of treating it as default", () => {
  const existing = [
    { paramType: "uri", operator: "match", paramName: "/", paramValue: "/a" },
  ];
  expect(mergeConditions(existing, [])).toEqual(existing);
});

it("returns a new array for the untouched default", () => {
  const untouched = [
    {
      paramType: "uri",
      operator: "pathPattern",
      paramName: "/",
      paramValue: "",
    },
  ];
  expect(mergeConditions(untouched, [])).not.toBe(untouched);
});

it("hides the name control for fixed condition types", () => {
  expect(FIXED_PARAM_TYPES).toEqual([
    "uri",
    "host",
    "ip",
    "req_method",
    "domain",
  ]);
  expect(FIXED_PARAM_TYPES).not.toContain("header");
  expect(FIXED_PARAM_TYPES).not.toContain("query");
});
