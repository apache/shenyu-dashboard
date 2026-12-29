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

import React from "react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { fetchMatchingConditions } from "../../../services/api";
import Form from "../../../components/ui/Form";
import { message } from "../../../components/ui/feedback";
import ConnectedRule from "./Rule";

jest.mock("../../../services/api", () => ({
  fetchMatchingConditions: jest.fn(() => Promise.resolve(null)),
}));
jest.mock("./RuleCopy", () => () => null);
jest.mock("../../../utils/IntlUtils", () => ({ getIntlContent: (key) => key }));
const Rule = Form.create()(ConnectedRule.WrappedComponent);
const conditions = [
  {
    paramType: "uri",
    paramName: "/",
    operator: "pathPattern",
    paramValue: "/fixture/**",
  },
];
function mount(extra = {}) {
  const handleOk = jest.fn();
  let handles;
  const dispatch = jest.fn(({ type, payload }) => {
    if (type === "pluginHandle/fetchByPluginId") handles = payload.callBack;
    if (type === "shenyuDict/fetchByType")
      payload.callBack([{ dictValue: "0", dictName: "and" }]);
  });
  render(
    <Rule
      dispatch={dispatch}
      pluginName="divide"
      pluginId="5"
      name="fixture"
      matchMode={0}
      sort={1}
      logged={false}
      enabled={false}
      matchRestful={false}
      handle='{"retry":0,"enabled":false}'
      ruleConditions={conditions.map((v) => ({ ...v }))}
      handleOk={handleOk}
      onCancel={jest.fn()}
      {...extra}
    />,
  );
  return {
    handleOk,
    resolve: (fields = [], json = true) => act(() => handles(fields, json)),
  };
}
it("submits JSON with false flags and zero values", async () => {
  const h = mount();
  h.resolve();
  fireEvent.click(screen.getByRole("button", { name: "SHENYU.COMMON.SURE" }));
  await waitFor(() => expect(h.handleOk).toHaveBeenCalledTimes(1));
  expect(h.handleOk.mock.calls[0][0]).toMatchObject({
    name: "fixture",
    enabled: false,
    logged: false,
    matchRestful: false,
    sort: 1,
    handle: '{"retry":0,"enabled":false}',
    ruleConditions: conditions,
  });
});

it.each([
  [
    "redirect",
    { redirectURI: "https://example.org/new", httpStatusCode: 301 },
    ["redirectURI"],
  ],
  [
    "rateLimiter",
    { replenishRate: "10", burstCapacity: "100", requestCount: 5 },
    ["replenishRate", "burstCapacity"],
  ],
  [
    "request",
    {
      preserveHost: "false",
      deferHeaderModification: true,
      header: { setHeaders: { "X-App": "demo" } },
    },
    ["preserveHost"],
  ],
])(
  "keeps settings outside the form when renaming a %s rule",
  async (pluginName, handle, fields) => {
    const h = mount({ pluginName, handle: JSON.stringify(handle) });
    h.resolve(
      [fields.map((field) => ({ field, label: field, value: handle[field] }))],
      false,
    );
    fireEvent.change(screen.getByDisplayValue("fixture"), {
      target: { value: "renamed" },
    });
    fireEvent.click(screen.getByRole("button", { name: "SHENYU.COMMON.SURE" }));
    await waitFor(() => expect(h.handleOk).toHaveBeenCalledTimes(1));
    const saved = h.handleOk.mock.calls[0][0];
    expect(saved.name).toBe("renamed");
    expect(JSON.parse(saved.handle)).toMatchObject(handle);
  },
);

it("applies field edits and removes a deleted request header", async () => {
  const handle = {
    deferHeaderModification: true,
    requestUniqueHeaders: "X-Old",
    header: { setHeaders: { "X-App": "demo" } },
  };
  const h = mount({ pluginName: "request", handle: JSON.stringify(handle) });
  h.resolve(
    [[{ field: "requestUniqueHeaders", label: "Headers", value: "X-Old" }]],
    false,
  );
  fireEvent.change(screen.getByDisplayValue("X-Old"), {
    target: { value: "X-New" },
  });
  fireEvent.click(screen.getByRole("tab", { name: "Headers" }));
  const headers = screen
    .getByDisplayValue("X-App")
    .closest('[role="tabpanel"]');
  fireEvent.click(
    within(headers).getByRole("button", { name: "SHENYU.COMMON.DELETE.NAME" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "SHENYU.COMMON.SURE" }));
  await waitFor(() => expect(h.handleOk).toHaveBeenCalledTimes(1));
  const saved = JSON.parse(h.handleOk.mock.calls[0][0].handle);
  expect(saved.header.setHeaders).toEqual({});
  expect(saved.requestUniqueHeaders).toBe("X-New");
  expect(saved.deferHeaderModification).toBe(true);
});

it("honors fields removed in the raw JSON editor", async () => {
  const h = mount({
    pluginName: "redirect",
    handle: '{"redirectURI":"/new","httpStatusCode":301}',
  });
  h.resolve();
  const edited = '{"redirectURI":"/new"}';
  fireEvent.change(screen.getByDisplayValue(/httpStatusCode/), {
    target: { value: edited },
  });
  fireEvent.click(screen.getByRole("button", { name: "SHENYU.COMMON.SURE" }));
  await waitFor(() => expect(h.handleOk).toHaveBeenCalledTimes(1));
  expect(h.handleOk.mock.calls[0][0].handle).toBe(edited);
});

it("blocks a structured edit that would overwrite a malformed handle", async () => {
  const h = mount({ pluginName: "redirect", handle: '{"httpStatusCode":' });
  h.resolve([[{ field: "redirectURI", label: "URI", value: "/new" }]], false);
  const error = jest.spyOn(message, "error").mockImplementation(() => {});
  try {
    fireEvent.click(screen.getByRole("button", { name: "SHENYU.COMMON.SURE" }));
    await waitFor(() =>
      expect(error).toHaveBeenCalledWith("SHENYU.PLUGIN.RULE.JSON.INVALID"),
    );
    expect(h.handleOk).not.toHaveBeenCalled();
  } finally {
    error.mockRestore();
  }
});

it("opens a custom request rule before handle metadata arrives and retains unvisited tabs", async () => {
  const handle = {
    header: { setHeaders: { "X-Flag": "false" } },
    parameter: { addParameters: { n: "0" } },
    cookie: { removeCookieKeys: ["old"] },
  };
  const h = mount({ pluginName: "request", handle: JSON.stringify(handle) });
  h.resolve();
  fireEvent.click(screen.getByRole("button", { name: "SHENYU.COMMON.SURE" }));
  await waitFor(() => expect(h.handleOk).toHaveBeenCalledTimes(1));
  expect(JSON.parse(h.handleOk.mock.calls[0][0].handle)).toMatchObject(handle);
});
it("creates a disabled shadow handle without raw JSON or metadata", async () => {
  const h = mount({ pluginName: "shadow", handle: undefined });
  expect(
    screen
      .getByRole("switch", { name: "SHENYU.SHADOW.ENABLE" })
      .getAttribute("aria-checked"),
  ).toBe("false");
  fireEvent.click(screen.getByRole("button", { name: "SHENYU.COMMON.SURE" }));
  await waitFor(() => expect(h.handleOk).toHaveBeenCalledTimes(1));
  expect(JSON.parse(h.handleOk.mock.calls[0][0].handle)).toMatchObject({
    enabled: false,
    sampleRate: 0,
    methods: ["GET", "HEAD", "OPTIONS", "TRACE"],
    forwardHeaders: ["Accept", "Content-Type"],
  });
});

it("edits a shadow handle and saves numbers, arrays, and headers with their JSON types", async () => {
  const h = mount({
    pluginName: "shadow",
    handle: JSON.stringify({
      enabled: true,
      target: "https://candidate.example/preview",
      sampleRate: 0.2,
      queueCapacity: 0,
      compareHeaders: [],
      extraHeaders: { "X-Environment": "candidate" },
      futureOption: true,
    }),
  });
  expect(screen.getByLabelText("SHENYU.SHADOW.TARGET").value).toBe(
    "https://candidate.example/preview",
  );
  fireEvent.change(screen.getByLabelText("SHENYU.SHADOW.SAMPLE_RATE"), {
    target: { value: "0.5" },
  });
  fireEvent.change(screen.getByLabelText("SHENYU.SHADOW.IGNORE_JSON_PATHS"), {
    target: { value: "$.createdAt\n$.items.id" },
  });
  fireEvent.click(screen.getByRole("button", { name: "SHENYU.COMMON.SURE" }));
  await waitFor(() => expect(h.handleOk).toHaveBeenCalledTimes(1));
  expect(h.handleOk.mock.calls[0][0].enabled).toBe(false);
  expect(JSON.parse(h.handleOk.mock.calls[0][0].handle)).toMatchObject({
    enabled: true,
    sampleRate: 0.5,
    queueCapacity: 0,
    compareHeaders: [],
    ignoreJsonPaths: ["$.createdAt", "$.items.id"],
    extraHeaders: { "X-Environment": "candidate" },
    futureOption: true,
  });
});

it("blocks an enabled shadow rule without a destination and rejects invalid bounds or headers", async () => {
  const h = mount({ pluginName: "shadow", handle: undefined });
  fireEvent.click(screen.getByRole("switch", { name: "SHENYU.SHADOW.ENABLE" }));
  fireEvent.change(screen.getByLabelText("SHENYU.SHADOW.METHODS"), {
    target: { value: "" },
  });
  fireEvent.change(screen.getByLabelText("SHENYU.SHADOW.SAMPLE_RATE"), {
    target: { value: "1.5" },
  });
  fireEvent.change(screen.getByLabelText("SHENYU.SHADOW.QUEUE_CAPACITY"), {
    target: { value: "1.5" },
  });
  fireEvent.change(screen.getByLabelText("SHENYU.SHADOW.EXTRA_HEADERS"), {
    target: { value: '{"X-Flag":true}' },
  });
  fireEvent.click(screen.getByRole("button", { name: "SHENYU.COMMON.SURE" }));
  expect(await screen.findByText("SHENYU.SHADOW.TARGET_INVALID")).toBeTruthy();
  expect(screen.getByText("SHENYU.SHADOW.METHODS_INVALID")).toBeTruthy();
  expect(screen.getByText("SHENYU.SHADOW.SAMPLE_RATE_INVALID")).toBeTruthy();
  expect(screen.getByText("SHENYU.SHADOW.QUEUE_CAPACITY_INVALID")).toBeTruthy();
  expect(screen.getByText("SHENYU.SHADOW.EXTRA_HEADERS_INVALID")).toBeTruthy();
  expect(h.handleOk).not.toHaveBeenCalled();
});

it.each(["GET, POST", "GET POST"])(
  "rejects multiple HTTP methods on one line: %s",
  async (methods) => {
    const h = mount({
      pluginName: "shadow",
      handle: '{"enabled":true,"target":"https://candidate.example"}',
    });
    const input = screen.getByLabelText("SHENYU.SHADOW.METHODS");
    fireEvent.change(input, { target: { value: methods } });
    const save = screen.getByRole("button", { name: "SHENYU.COMMON.SURE" });
    fireEvent.click(save);
    expect(
      await screen.findByText("SHENYU.SHADOW.METHODS_INVALID"),
    ).toBeTruthy();
    expect(h.handleOk).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: "GET\n\nPOST" } });
    fireEvent.click(save);
    await waitFor(() => expect(h.handleOk).toHaveBeenCalledTimes(1));
    expect(JSON.parse(h.handleOk.mock.calls[0][0].handle).methods).toEqual([
      "GET",
      "POST",
    ]);
  },
);

it.each(["http://shadow_service:8080", "https://bücher.example"])(
  "rejects a destination without a Java URI host: %s",
  async (target) => {
    const h = mount({
      pluginName: "shadow",
      handle: JSON.stringify({ enabled: true, target }),
    });
    const input = screen.getByLabelText("SHENYU.SHADOW.TARGET");
    expect(input.value).toBe(target);
    const save = screen.getByRole("button", { name: "SHENYU.COMMON.SURE" });
    fireEvent.click(save);
    expect(
      await screen.findByText("SHENYU.SHADOW.TARGET_INVALID"),
    ).toBeTruthy();
    expect(h.handleOk).not.toHaveBeenCalled();

    const validTarget = "http://[2001:db8::1]:8080/preview";
    fireEvent.change(input, { target: { value: validTarget } });
    fireEvent.click(save);
    await waitFor(() => expect(h.handleOk).toHaveBeenCalledTimes(1));
    expect(JSON.parse(h.handleOk.mock.calls[0][0].handle).target).toBe(
      validTarget,
    );
  },
);

it("repairs a non-object Shadow handle without calling the Admin API directly", async () => {
  const h = mount({ pluginName: "shadow", handle: "null" });
  const input = screen.getByLabelText("SHENYU.SHADOW.HANDLE_JSON");
  expect(input.value).toBe("null");
  const save = screen.getByRole("button", { name: "SHENYU.COMMON.SURE" });
  fireEvent.click(save);
  expect(
    await screen.findByText("SHENYU.PLUGIN.RULE.JSON.INVALID"),
  ).toBeTruthy();
  expect(h.handleOk).not.toHaveBeenCalled();

  const repaired = '{"enabled":false,"sampleRate":0,"futureOption":true}';
  fireEvent.change(input, { target: { value: repaired } });
  fireEvent.click(save);
  await waitFor(() => expect(h.handleOk).toHaveBeenCalledTimes(1));
  expect(h.handleOk.mock.calls[0][0].handle).toBe(repaired);
});

it("keeps date and time components of a time condition", () => {
  mount({
    ruleConditions: [
      {
        paramType: "header",
        paramName: "timestamp",
        operator: "TimeAfter",
        paramValue: "2026-11-15 12:34:56",
      },
    ],
  });
  expect(screen.getByDisplayValue("2026-11-15")).toBeTruthy();
  expect(screen.getByDisplayValue("12:34:56")).toBeTruthy();
});

it("submits structured metadata with zero and false after delayed loading", async () => {
  const h = mount();
  h.resolve(
    [
      [
        { field: "retry", label: "Retry", dataType: 1, value: 0 },
        {
          field: "enabled",
          label: "Enabled",
          dataType: 3,
          value: false,
          dictOptions: [
            { dictValue: true, dictName: "True" },
            { dictValue: false, dictName: "False" },
          ],
        },
      ],
    ],
    false,
  );
  fireEvent.click(screen.getByRole("button", { name: "SHENYU.COMMON.SURE" }));
  await waitFor(() => expect(h.handleOk).toHaveBeenCalledTimes(1));
  expect(JSON.parse(h.handleOk.mock.calls[0][0].handle)).toEqual({
    retry: 0,
    enabled: "false",
  });
});

it("blocks submission until handle metadata has loaded", () => {
  const h = mount();
  expect(
    screen.getByRole("button", { name: "SHENYU.COMMON.SURE" }).disabled,
  ).toBe(true);
  fireEvent.submit(document.querySelector("form"));
  expect(h.handleOk).not.toHaveBeenCalled();
  h.resolve();
  expect(
    screen.getByRole("button", { name: "SHENYU.COMMON.SURE" }).disabled,
  ).toBe(false);
});

it("serializes a time edit as HH:mm:ss instead of a Date description", async () => {
  const h = mount({
    ruleConditions: [
      {
        paramType: "header",
        paramName: "timestamp",
        operator: "TimeAfter",
        paramValue: "2026-11-15 12:34:56",
      },
    ],
  });
  h.resolve();
  const input = screen.getByDisplayValue("12:34:56");
  fireEvent.change(input, { target: { value: "13:35:57" } });
  fireEvent.blur(input);
  fireEvent.click(screen.getByRole("button", { name: "SHENYU.COMMON.SURE" }));
  await waitFor(() => expect(h.handleOk).toHaveBeenCalledTimes(1));
  expect(h.handleOk.mock.calls[0][0].ruleConditions[0].paramValue).toBe(
    "2026-11-15 13:35:57",
  );
});

it("serializes a date edit while keeping its time component", async () => {
  const h = mount({
    ruleConditions: [
      {
        paramType: "header",
        paramName: "timestamp",
        operator: "TimeAfter",
        paramValue: "2026-11-15 12:34:56",
      },
    ],
  });
  h.resolve();
  const input = screen.getByDisplayValue("2026-11-15");
  fireEvent.change(input, { target: { value: "2026-11-16" } });
  fireEvent.keyDown(input, { key: "Enter", keyCode: 13 });
  fireEvent.blur(input);
  fireEvent.click(screen.getByRole("button", { name: "SHENYU.COMMON.SURE" }));
  await waitFor(() => expect(h.handleOk).toHaveBeenCalledTimes(1));
  expect(h.handleOk.mock.calls[0][0].ruleConditions[0].paramValue).toBe(
    "2026-11-16 12:34:56",
  );
});

it("preserves existing method conditions while async descriptors replace the dictionary controls", async () => {
  fetchMatchingConditions.mockResolvedValueOnce({
    code: 200,
    data: {
      version: "1",
      sources: [
        {
          id: "req_method",
          displayKey: "method-label",
          status: "SUPPORTED",
          valueType: "HTTP_METHOD",
          runtimeRegistered: true,
          operatorIds: ["="],
          examples: [],
        },
      ],
      operators: [{ id: "=", displayKey: "operator-label" }],
    },
  });
  const stored = {
    paramType: "req_method",
    operator: "=",
    paramName: "saved-placeholder",
    paramValue: "PROPFIND",
  };
  const form = mount({ ruleConditions: [stored] });
  form.resolve([]);
  const input = await screen.findByRole("combobox", {
    name: "SHENYU.CONDITION.VALUE",
  });
  expect(input.value).toBe("PROPFIND");
  expect(input.list).toBeTruthy();
  const source = screen.getByRole("combobox", {
    name: "SHENYU.CONDITION.SOURCE",
  });
  expect(source.tabIndex).toBe(0);
  fireEvent.keyPress(source, { key: "Enter", charCode: 13 });
  await waitFor(() =>
    expect(source.getAttribute("aria-expanded")).toBe("true"),
  );
  fireEvent.keyDown(source, { key: "Escape", keyCode: 27, which: 27 });
  await waitFor(() =>
    expect(source.getAttribute("aria-expanded")).toBe("false"),
  );
  fireEvent.click(screen.getByRole("button", { name: "SHENYU.COMMON.SURE" }));
  await waitFor(() => expect(form.handleOk).toHaveBeenCalled());
  expect(form.handleOk.mock.calls[0][0].ruleConditions).toEqual([stored]);
});

it("associates strict Admin write errors with the submitted row and drops stale errors after an edit", async () => {
  const row = {
    paramType: "header",
    operator: "regex",
    paramName: "X-Tenant",
    paramValue: "[",
  };
  const form = mount({ matchMode: 0, type: 1, ruleConditions: [row] });
  form.resolve([]);
  fireEvent.click(screen.getByRole("button", { name: "SHENYU.COMMON.SURE" }));
  await waitFor(() => expect(form.handleOk).toHaveBeenCalled());
  const report = form.handleOk.mock.calls[0][1];
  const error =
    "Matching condition validation failed: conditions[0].paramValue=INVALID_REGEX";
  act(() => expect(report(error)).toBe(true));
  expect(screen.getByRole("alert").textContent).toContain(
    "SHENYU.CONDITION.ERROR.INVALID_REGEX",
  );
  fireEvent.change(screen.getByDisplayValue("["), {
    target: { value: "[A-Z]" },
  });
  expect(screen.queryByRole("alert")).toBeNull();
  act(() => report(error));
  expect(screen.queryByRole("alert")).toBeNull();
});

it("keeps the custom gateway's field name for an unregistered descriptor and repairs a missing wire placeholder explicitly", async () => {
  const source = {
    id: "form-data",
    displayKey: "custom-label",
    status: "DECLARED_NOT_REGISTERED",
    paramNameRequired: false,
    runtimeRegistered: false,
    operatorIds: ["="],
  };
  fetchMatchingConditions.mockResolvedValueOnce({
    code: 200,
    data: {
      version: "1",
      sources: [source],
      operators: [{ id: "=", displayKey: "equals" }],
    },
  });
  const stored = {
    paramType: source.id,
    paramName: "X-Custom",
    operator: "=",
    paramValue: "one",
  };
  const broken = { ...stored, paramName: "", paramValue: "two" };
  const form = mount({
    type: 1,
    matchMode: 0,
    ruleConditions: [stored, broken],
  });
  form.resolve([]);
  await screen.findByRole("button", {
    name: "SHENYU.CONDITION.USE_PLACEHOLDER",
  });
  expect(screen.getByDisplayValue("X-Custom")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "SHENYU.COMMON.SURE" }));
  expect(form.handleOk).not.toHaveBeenCalled();
  fireEvent.click(
    screen.getByRole("button", { name: "SHENYU.CONDITION.USE_PLACEHOLDER" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "SHENYU.COMMON.SURE" }));
  await waitFor(() => expect(form.handleOk).toHaveBeenCalled());
  expect(form.handleOk.mock.calls[0][0].ruleConditions).toEqual([
    stored,
    { ...broken, paramName: "/" },
  ]);
});
