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

import { notification } from "../components/ui/feedback";
import fetch from "./fetch";
import request, { setRequestDispatch } from "./request";

jest.mock("./fetch", () => jest.fn());
jest.mock("../components/ui/feedback", () => ({
  notification: { error: jest.fn() },
}));
jest.mock("../index", () => {
  throw new Error("The request utility must not initialize the application");
});
jest.mock("./IntlUtils", () => ({ getIntlContent: (key) => key }));

const payload = { code: 200, data: { id: "rule-1" } };
const dispatch = jest.fn();
function response(status = 200, body = payload) {
  return {
    status,
    statusText: "Request failed",
    url: "/rule",
    json: jest.fn().mockResolvedValue(body),
  };
}

beforeEach(() => {
  setRequestDispatch(dispatch);
  window.sessionStorage.clear();
  fetch.mockReset();
  fetch.mockResolvedValue(response());
});

afterEach(() => window.sessionStorage.clear());

it("returns the API payload without requiring options or a token", async () => {
  await expect(request("/rule")).resolves.toEqual(payload);
  expect(fetch).toHaveBeenCalledWith("/rule", {});
});

it.each(["POST", "PUT", "DELETE"])(
  "serializes %s JSON without losing false, zero, empty or nested values",
  async (method) => {
    const body = Object.freeze({
      enabled: false,
      sort: 0,
      name: "",
      nullable: null,
      config: { nodes: ["a", "b"] },
    });
    const headers = Object.freeze({ "X-Custom": "value" });
    const options = Object.freeze({ method, body, headers });
    window.sessionStorage.setItem("token", "session-token");
    await request("/rule", options);
    const sent = fetch.mock.calls[0][1];
    expect(JSON.parse(sent.body)).toEqual(body);
    expect(sent.headers).toMatchObject({
      "Content-Type": "application/json; charset=utf-8",
      "X-Access-Token": "session-token",
      "X-Custom": "value",
    });
    expect(options.body).toBe(body);
    expect(options.headers).toEqual({ "X-Custom": "value" });
  },
);

it("keeps FormData intact and lets the browser supply the multipart boundary", async () => {
  const body = new FormData();
  body.append("file", new File(["plugin"], "plugin.jar"));
  window.sessionStorage.setItem("token", "session-token");
  await request("/plugin-template", { method: "POST", body });
  const sent = fetch.mock.calls[0][1];
  expect(sent.body).toBe(body);
  expect(sent.headers["X-Access-Token"]).toBe("session-token");
  expect(sent.headers).not.toHaveProperty("Content-Type");
});

it("reads the current token for each call instead of retaining an old session", async () => {
  window.sessionStorage.setItem("token", "first");
  await request("/rule");
  window.sessionStorage.setItem("token", "second");
  await request("/rule");
  window.sessionStorage.removeItem("token");
  await request("/rule");
  expect(fetch.mock.calls[0][1].headers["X-Access-Token"]).toBe("first");
  expect(fetch.mock.calls[1][1].headers["X-Access-Token"]).toBe("second");
  expect(fetch.mock.calls[2][1].headers).toBeUndefined();
});

it("preserves custom content types", async () => {
  await request("/rule", {
    method: "POST",
    headers: { "Content-Type": "application/custom+json" },
    body: {},
  });
  expect(fetch.mock.calls[0][1].headers["Content-Type"]).toBe(
    "application/custom+json",
  );
});

it.each([200, 201])("returns JSON for successful status %s", async (status) => {
  fetch.mockResolvedValue(response(status));
  await expect(request("/rule", { method: "DELETE" })).resolves.toEqual(
    payload,
  );
});

it("does not parse JSON from an empty 204 response", async () => {
  const empty = response(204);
  empty.json.mockRejectedValue(new SyntaxError("Unexpected end of JSON input"));
  fetch.mockResolvedValue(empty);
  await expect(request("/rule", { method: "DELETE" })).resolves.toBeNull();
  expect(empty.json).not.toHaveBeenCalled();
});

it.each(["http", "application"])(
  "rejects %s 401 and delegates session cleanup to logout",
  async (kind) => {
    const unauthorized =
      kind === "http"
        ? response(401)
        : response(200, { code: 401, message: "Session expired" });
    fetch.mockResolvedValue(unauthorized);
    await expect(request("/rule")).rejects.toMatchObject({ name: 401 });
    expect(dispatch.mock.calls).toEqual([[{ type: "login/logout" }]]);
    expect(notification.error).toHaveBeenCalledTimes(1);
    expect(notification.error).toHaveBeenCalledWith({
      message: "SHENYU.MESSAGE.SESSION.INVALID",
      description: "SHENYU.MESSAGE.SESSION.RELOGIN",
    });
  },
);

it.each([403, 404, 500, 503])(
  "rejects HTTP %s without logging the user out",
  async (status) => {
    const failed = response(status);
    failed.url =
      "http://gateway/permission/getUserPermissionByNamespace?namespaceId=long-id";
    fetch.mockResolvedValue(failed);
    await expect(request("/rule")).rejects.toMatchObject({
      name: status,
      response: failed,
    });
    expect(failed.json).not.toHaveBeenCalled();
    expect(notification.error).toHaveBeenCalledTimes(1);
    expect(notification.error).toHaveBeenCalledWith({
      message: `SHENYU.REQUEST.ERROR ${status}`,
      description: `SHENYU.REQUEST.STATUS.${status}`,
    });
    expect(dispatch).not.toHaveBeenCalled();
  },
);

it("propagates network failures unchanged to callers", async () => {
  const error = new TypeError("Failed to fetch");
  fetch.mockRejectedValue(error);
  await expect(request("/rule")).rejects.toBe(error);
  expect(dispatch).not.toHaveBeenCalled();
});

it("propagates malformed JSON instead of resolving with undefined", async () => {
  const invalid = response();
  const error = new SyntaxError("Invalid JSON");
  invalid.json.mockRejectedValue(error);
  fetch.mockResolvedValue(invalid);
  await expect(request("/rule")).rejects.toBe(error);
});

it("leaves non-authentication business errors available to model callers", async () => {
  const rejected = {
    code: 400,
    message: "A rule with this name already exists",
  };
  fetch.mockResolvedValue(response(200, rejected));
  await expect(request("/rule")).resolves.toEqual(rejected);
  expect(dispatch).not.toHaveBeenCalled();
});

it("uses the current dispatcher when an in-flight request becomes unauthorized", async () => {
  let complete;
  fetch.mockReturnValue(
    new Promise((resolve) => {
      complete = resolve;
    }),
  );
  const pending = request("/rule");
  const nextDispatch = jest.fn();
  setRequestDispatch(nextDispatch);
  complete(response(401));
  await expect(pending).rejects.toMatchObject({ name: 401 });
  expect(dispatch).not.toHaveBeenCalled();
  expect(nextDispatch.mock.calls).toEqual([[{ type: "login/logout" }]]);
});

it.each(["http", "application"])(
  "ignores an obsolete session's late %s 401 after re-login",
  async (kind) => {
    let complete;
    window.sessionStorage.setItem("token", "expired-session");
    fetch.mockReturnValue(
      new Promise((resolve) => {
        complete = resolve;
      }),
    );
    const pending = request("/permission");
    window.sessionStorage.setItem("token", "new-session");
    complete(
      kind === "http"
        ? response(401)
        : response(200, {
            code: 401,
            message: "Expired session",
          }),
    );
    await expect(pending).rejects.toMatchObject({ name: 401 });
    expect(dispatch).not.toHaveBeenCalled();
    expect(notification.error).not.toHaveBeenCalled();
    expect(window.sessionStorage.getItem("token")).toBe("new-session");
  },
);

it("keeps an unavailable optional endpoint quiet on older Admin servers", async () => {
  fetch.mockResolvedValue(response(404));
  await expect(
    request("/matching-conditions", { method: "GET", optional: true }),
  ).rejects.toMatchObject({ name: 404 });
  expect(notification.error).not.toHaveBeenCalled();
  expect(fetch).toHaveBeenCalledWith("/matching-conditions", { method: "GET" });
});
