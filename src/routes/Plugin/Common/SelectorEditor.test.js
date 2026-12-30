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
import { runSaga } from "redux-saga";
import * as effects from "redux-saga/effects";
import {
  fetchMatchingConditions,
  fetchPluginHandleByPluginId,
} from "../../../services/api";
import pluginHandle from "../../../models/pluginHandle";
import Form from "../../../components/ui/Form";
import ConnectedSelector from "./Selector";

jest.mock("../../../services/api", () => ({
  fetchMatchingConditions: jest.fn(() => Promise.resolve(null)),
  fetchPluginHandleByPluginId: jest.fn(),
}));
jest.mock("./SelectorCopy", () => () => null);
jest.mock("../Discovery/DiscoveryLookupModal", () => () => null);
jest.mock("../../../utils/IntlUtils", () => {
  const en = jest.requireActual("../../../locales/en-US.json");
  return {
    getIntlContent: (key) => (key.startsWith("SHENYU.IMPORT.") ? en[key] : key),
  };
});
const Selector = Form.create()(ConnectedSelector.WrappedComponent);
const upstream = {
  key: 1,
  id: "upstream-1",
  protocol: "http://",
  url: "example.invalid:8080",
  status: 0,
  weight: 0,
  startupTime: 0,
  warmupTime: 0,
  gray: false,
};
function mount(extra = {}) {
  let callback;
  const handleOk = jest.fn();
  const dispatch = jest.fn(({ type, payload }) => {
    if (type === "pluginHandle/fetchByPluginId") callback = payload.callBack;
    if (type === "shenyuDict/fetchByType") payload.callBack([]);
  });
  render(
    <Selector
      dispatch={dispatch}
      pluginId="20"
      pluginName="fixture"
      platform={{
        selectorTypeEnums: [
          { code: 0, name: "All" },
          { code: 1, name: "Custom" },
        ],
      }}
      discovery={{ typeEnums: ["local", "zookeeper"] }}
      name="fixture"
      type={0}
      sort={1}
      logged={false}
      enabled={false}
      continued={false}
      handleOk={handleOk}
      onCancel={jest.fn()}
      {...extra}
    />,
  );
  return { handleOk, resolve: (fields) => act(() => callback(fields)) };
}

const dubboHandle = JSON.stringify([{ url: "alpha.example:20880" }]);

function mountDubbo(handle = dubboHandle) {
  return mount({
    pluginId: "6",
    pluginName: "dubbo",
    multiSelectorHandle: true,
    handle,
    dispatch(action) {
      if (action.type === "pluginHandle/fetchByPluginId") {
        return runSaga(
          {},
          pluginHandle.effects.fetchByPluginId,
          action,
          effects,
        ).done;
      }
    },
  });
}

it("blocks Dubbo saves until the fields load and then submits the edited upstream", async () => {
  let finish;
  fetchPluginHandleByPluginId.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const { handleOk } = mountDubbo();
  const name = screen.getByDisplayValue("fixture");
  fireEvent.change(name, { target: { value: "renamed" } });
  const save = screen.getByRole("button", { name: "SHENYU.COMMON.SURE" });
  await act(async () => {
    fireEvent.click(save);
    fireEvent.submit(name.form);
  });
  expect(handleOk).not.toHaveBeenCalled();
  expect(save.disabled).toBe(true);

  await act(async () => {
    finish({ code: 200, data: [{ field: "url", label: "URL", dataType: 2 }] });
  });
  fireEvent.change(screen.getByDisplayValue("alpha.example:20880"), {
    target: { value: "beta.example:20880" },
  });
  fireEvent.click(save);
  await waitFor(() => expect(handleOk).toHaveBeenCalledTimes(1));
  expect(handleOk.mock.calls[0][0]).toMatchObject({
    name: "renamed",
    handle: JSON.stringify([{ url: "beta.example:20880" }]),
  });
});

it.each([
  ["an application error", () => Promise.resolve({ code: 500 })],
  ["a network error", () => Promise.reject(new Error("offline"))],
])(
  "keeps Dubbo saves blocked after %s and preserves the upstream when retry returns no fields",
  async (_, fail) => {
    fetchPluginHandleByPluginId
      .mockImplementationOnce(fail)
      .mockResolvedValueOnce({ code: 200, data: [] });
    const { handleOk } = mountDubbo();
    const name = screen.getByDisplayValue("fixture");
    fireEvent.change(name, { target: { value: "renamed" } });
    const save = screen.getByRole("button", { name: "SHENYU.COMMON.SURE" });
    await screen.findByRole("alert");
    expect(save.disabled).toBe(true);
    await act(async () => {
      fireEvent.submit(name.form);
    });
    expect(handleOk).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getByRole("button", { name: "SHENYU.COMMON.PAGE.RETRY" }),
    );
    await waitFor(() => expect(save.disabled).toBe(false));
    fireEvent.click(save);
    await waitFor(() => expect(handleOk).toHaveBeenCalledTimes(1));
    expect(handleOk.mock.calls[0][0]).toMatchObject({
      name: "renamed",
      handle: dubboHandle,
    });
  },
);

it("allows a new multi-handle selector with no field definitions", async () => {
  fetchPluginHandleByPluginId.mockResolvedValueOnce({ code: 200, data: [] });
  const { handleOk } = mountDubbo("");
  const save = screen.getByRole("button", { name: "SHENYU.COMMON.SURE" });
  await waitFor(() => expect(save.disabled).toBe(false));
  fireEvent.click(save);
  await waitFor(() => expect(handleOk).toHaveBeenCalledTimes(1));
  expect(handleOk.mock.calls[0][0].handle).toBe("[]");
});

it("retains zero, false and flags when saving a structured selector", async () => {
  const h = mount();
  h.resolve([
    [
      { field: "count", label: "Count", dataType: 1, value: 0 },
      {
        field: "flag",
        label: "Flag",
        dataType: 3,
        value: false,
        dictOptions: [{ dictValue: false, dictName: "False" }],
      },
    ],
  ]);
  fireEvent.click(screen.getByRole("button", { name: "SHENYU.COMMON.SURE" }));
  await waitFor(() => expect(h.handleOk).toHaveBeenCalledTimes(1));
  expect(h.handleOk.mock.calls[0][0]).toMatchObject({
    logged: false,
    enabled: false,
    continued: false,
    sort: 1,
  });
  expect(JSON.parse(h.handleOk.mock.calls[0][0].handle)).toEqual({
    count: 0,
    flag: "false",
  });
});
it.each([0, 1, 2])(
  "removes Dubbo upstream %i and saves the remaining addresses and weights",
  async (index) => {
    const form = mount({
      pluginId: "6",
      pluginName: "dubbo",
      multiSelectorHandle: true,
    });
    const rows = [
      { url: "a.example:20880", weight: 0 },
      { url: "b.example:20880", weight: 50 },
      { url: "c.example:20880", weight: 100 },
    ];
    form.resolve(
      rows.map(({ url, weight }) => [
        { field: "url", label: "URL", dataType: 2, value: url },
        { field: "weight", label: "Weight", dataType: 1, value: weight },
      ]),
    );
    fireEvent.change(screen.getByDisplayValue(rows[2].url), {
      target: { value: "edited.example:20880" },
    });
    rows[2].url = "edited.example:20880";
    const submit = screen.getByRole("button", { name: "SHENYU.COMMON.SURE" });
    fireEvent.click(
      screen.getAllByRole("button", { name: "SHENYU.COMMON.DELETE.NAME" })[
        index
      ],
    );
    const buttons = await screen.findAllByRole("button", {
      name: "SHENYU.COMMON.SURE",
    });
    fireEvent.click(buttons.find((button) => button !== submit));
    const remaining = rows.filter((_, position) => position !== index);
    expect(
      screen.getAllByDisplayValue(/:20880$/).map((input) => input.value),
    ).toEqual(remaining.map((row) => row.url));
    fireEvent.click(submit);
    await waitFor(() => expect(form.handleOk).toHaveBeenCalledTimes(1));
    expect(JSON.parse(form.handleOk.mock.calls[0][0].handle)).toEqual(
      remaining,
    );
  },
);

it("saves an upstream row independently of the parent selector form", async () => {
  const h = mount({
    pluginId: "5",
    isDiscovery: true,
    isAdd: true,
    discoveryConfig: { discoveryType: "" },
    discoveryUpstreams: [upstream],
  });
  h.resolve([]);
  fireEvent.click(
    screen.getByRole("tab", {
      name: "SHENYU.DISCOVERY.SELECTOR.CONFIG.DISCOVERY",
    }),
  );
  fireEvent.click(
    screen.getByRole("button", {
      name: "SHENYU.DISCOVERY.SELECTOR.UPSTREAM.EDIT",
    }),
  );
  fireEvent.change(screen.getByDisplayValue("example.invalid:8080"), {
    target: { value: "updated.invalid:8080" },
  });
  fireEvent.click(
    screen.getByRole("button", {
      name: "SHENYU.DISCOVERY.SELECTOR.UPSTREAM.SAVE",
    }),
  );
  expect(h.handleOk).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "SHENYU.COMMON.SURE" }));
  await waitFor(() => expect(h.handleOk).toHaveBeenCalledTimes(1));
  expect(h.handleOk.mock.calls[0][0].upstreams).toEqual([
    { ...upstream, url: "updated.invalid:8080" },
  ]);
  expect(document.querySelectorAll("form form")).toHaveLength(0);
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
  const form = mount({ type: 1, matchMode: 0, selectorConditions: [stored] });
  form.resolve([]);
  const input = await screen.findByRole("combobox", {
    name: "SHENYU.CONDITION.VALUE",
  });
  expect(input.value).toBe("PROPFIND");
  expect(input.list).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "SHENYU.COMMON.SURE" }));
  await waitFor(() => expect(form.handleOk).toHaveBeenCalled());
  expect(form.handleOk.mock.calls[0][0].selectorConditions).toEqual([stored]);
});

it("associates strict Admin write errors with the submitted row and drops stale errors after an edit", async () => {
  const row = {
    paramType: "header",
    operator: "regex",
    paramName: "X-Tenant",
    paramValue: "[",
  };
  const form = mount({ matchMode: 0, type: 1, selectorConditions: [row] });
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
    id: "path",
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
    selectorConditions: [stored, broken],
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
  expect(form.handleOk.mock.calls[0][0].selectorConditions).toEqual([
    stored,
    { ...broken, paramName: "/" },
  ]);
});

function openRequestImport(sample) {
  fireEvent.click(
    screen.getByRole("button", { name: "SHENYU.RULE.IMPORT_REQUEST" }),
  );
  const dialog = within(
    screen.getByRole("dialog", { name: "Import from cURL or HTTP request" }),
  );
  fireEvent.change(dialog.getByLabelText("Request sample"), {
    target: { value: sample },
  });
  fireEvent.click(dialog.getByRole("button", { name: "Parse" }));
  return dialog;
}

it("appends selected cURL conditions without submitting or changing selector options", async () => {
  const existing = {
    paramType: "header",
    operator: "=",
    paramName: "X-Existing",
    paramValue: "keep",
  };
  const form = mount({
    type: 1,
    matchMode: 1,
    sort: 7,
    selectorConditions: [existing],
  });
  form.resolve([[{ field: "count", label: "Count", dataType: 1, value: 3 }]]);
  const dialog = openRequestImport(
    "curl 'https://api.example.com/orders/123' -H 'X-Tenant: trial' -H 'Authorization: Bearer example'",
  );
  expect(dialog.getByRole("checkbox", { name: "Request path" }).checked).toBe(
    true,
  );
  expect(dialog.getByRole("checkbox", { name: "HTTP method" }).checked).toBe(
    true,
  );
  const header = dialog.getByRole("checkbox", { name: /^Header X-Tenant$/i });
  expect(header.checked).toBe(false);
  expect(
    dialog.getByRole("checkbox", { name: /^Header Authorization$/i }).checked,
  ).toBe(false);
  fireEvent.click(header);
  fireEvent.click(dialog.getByRole("button", { name: "Apply selected" }));

  expect(form.handleOk).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "SHENYU.COMMON.SURE" }));
  await waitFor(() => expect(form.handleOk).toHaveBeenCalledTimes(1));
  const [payload] = form.handleOk.mock.calls[0];
  expect(payload).toMatchObject({ matchMode: "1", sort: 7 });
  expect(JSON.parse(payload.handle)).toEqual({ count: 3 });
  expect(payload.selectorConditions).toEqual([
    existing,
    {
      paramType: "uri",
      operator: "=",
      paramName: "/",
      paramValue: "/orders/123",
    },
    {
      paramType: "req_method",
      operator: "=",
      paramName: "/",
      paramValue: "GET",
    },
    {
      paramType: "header",
      operator: "=",
      paramName: "X-Tenant",
      paramValue: "trial",
    },
  ]);
});

it("applies a confirmed path template over the untouched selector row", async () => {
  const form = mount({ type: 1, matchMode: 0 });
  form.resolve([]);
  const dialog = openRequestImport(
    "POST /orders/123 HTTP/1.1\nHost: api.example.com\n\n",
  );
  fireEvent.click(dialog.getByRole("radio", { name: /\/orders\/\{id\}/ }));
  expect(dialog.getByText("uri pathPattern / /orders/{id}")).toBeTruthy();
  fireEvent.click(dialog.getByRole("button", { name: "Apply selected" }));
  expect(form.handleOk).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "SHENYU.COMMON.SURE" }));
  await waitFor(() => expect(form.handleOk).toHaveBeenCalledTimes(1));
  expect(form.handleOk.mock.calls[0][0].selectorConditions).toEqual([
    {
      paramType: "uri",
      operator: "pathPattern",
      paramName: "/",
      paramValue: "/orders/{id}",
    },
    {
      paramType: "req_method",
      operator: "=",
      paramName: "/",
      paramValue: "POST",
    },
  ]);
});

it("leaves saved conditions intact after cancel and disables applying invalid input", async () => {
  const stored = {
    paramType: "header",
    operator: "=",
    paramName: "X-Tenant",
    paramValue: "keep",
  };
  const form = mount({ type: 1, matchMode: 0, selectorConditions: [stored] });
  form.resolve([]);
  const parsed = openRequestImport("curl https://api.example.com/ignored/123");
  fireEvent.click(parsed.getByRole("radio", { name: /\/ignored\/\*\*/ }));
  fireEvent.click(parsed.getByRole("button", { name: "Cancel" }));

  const invalid = openRequestImport("not-a-request");
  expect(
    invalid.getByText("This sample is only partly supported"),
  ).toBeTruthy();
  const apply = invalid.getByRole("button", { name: "Apply selected" });
  expect(apply.disabled).toBe(true);
  fireEvent.click(apply);
  fireEvent.click(invalid.getByRole("button", { name: "Cancel" }));

  expect(form.handleOk).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "SHENYU.COMMON.SURE" }));
  await waitFor(() => expect(form.handleOk).toHaveBeenCalledTimes(1));
  expect(form.handleOk.mock.calls[0][0].selectorConditions).toEqual([stored]);
});
