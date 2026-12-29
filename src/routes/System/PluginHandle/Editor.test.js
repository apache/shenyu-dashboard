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

import "regenerator-runtime/runtime";
import React from "react";
import { createMemoryHistory } from "history";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { renderWithProviders } from "../../../../tests/renderWithProviders";
import { message } from "../../../components/ui/feedback";
import pluginHandle from "../../../models/pluginHandle";
import createApp from "../../../runtime/createApp";
import {
  addPluginHandle,
  findPluginHandle,
  getAllPluginHandles,
  getPluginDropDownList,
  updatePluginHandle,
} from "../../../services/api";
import PluginHandle from "./index";

jest.mock("../../../services/api", () => ({
  addPluginHandle: jest.fn(),
  findPluginHandle: jest.fn(),
  getAllPluginHandles: jest.fn(),
  getPluginDropDownList: jest.fn(),
  updatePluginHandle: jest.fn(),
}));
jest.mock("../../../utils/IntlUtils", () => ({
  getCurrentLocale: jest.fn(),
  getIntlContent: (key) => key,
}));

const options = {
  required: "1",
  defaultValue: "30",
  placeholder: "Seconds",
  rule: "^[0-9]+$",
};
const saved = {
  id: "handle-1",
  pluginId: "plugin-1",
  field: "timeout",
  label: "Timeout",
  dataType: 1,
  type: 2,
  sort: 0,
  extObj: JSON.stringify(options),
};

function page(...rows) {
  return {
    code: 200,
    data: {
      dataList: rows.map((row) => ({ ...row })),
      page: { totalCount: rows.length },
    },
  };
}

let app;
async function openList(permission) {
  getPluginDropDownList.mockResolvedValue({
    code: 200,
    data: [{ id: saved.pluginId, name: "Divide" }],
  });
  getAllPluginHandles.mockResolvedValueOnce(page(saved));
  findPluginHandle.mockResolvedValue({ code: 200, data: { ...saved } });
  app = createApp({ history: createMemoryHistory() });
  app.model({
    namespace: "global",
    state: {
      language: "en-US",
      permissions: {
        button: [{ perms: `system:pluginHandler:${permission}` }],
      },
    },
  });
  app.model({ namespace: "loading", state: { effects: {} } });
  app.model({
    ...pluginHandle,
    effects: { ...pluginHandle.effects },
    reducers: { ...pluginHandle.reducers },
  });
  app.start();
  renderWithProviders(<PluginHandle />, {
    store: app._store, // eslint-disable-line no-underscore-dangle
  });
  await screen.findByText(saved.field);
}

afterEach(() => {
  cleanup();
  app.unmodel("pluginHandle");
  message.destroy();
  jest.resetAllMocks();
});

async function openEditor(action) {
  fireEvent.click(screen.getByText(action));
  return within(await screen.findByRole("dialog"));
}

const change = (input, value) => fireEvent.change(input, { target: { value } });
const save = () => fireEvent.click(screen.getByText("SHENYU.COMMON.SURE"));

it("creates a numeric field only after the invalid default is corrected", async () => {
  await openList("add");
  const editor = await openEditor("SHENYU.SYSTEM.ADDDATA");
  fireEvent.click(
    editor.getByRole("combobox", { name: "SHENYU.PLUGIN.PLUGIN.NAME" }),
  );
  fireEvent.click(await screen.findByRole("option", { name: /Divide$/ }));
  change(editor.getByPlaceholderText("SHENYU.PLUGIN.FIELD"), "retries");
  change(editor.getByPlaceholderText("SHENYU.PLUGIN.DESCRIBE"), "Retries");
  const input = editor.getByPlaceholderText("SHENYU.PLUGIN.DEFAULTVALUE");
  change(input, "invalid");
  save();
  await screen.findByText(
    "SHENYU.PLUGIN.DEFAULTVALUESHENYU.COMMON.WARN.INPUT_NUMBER",
  );
  expect(addPluginHandle).not.toHaveBeenCalled();
  expect(getAllPluginHandles).toHaveBeenCalledTimes(1);

  addPluginHandle.mockResolvedValueOnce({ code: 200 });
  getAllPluginHandles.mockResolvedValueOnce(
    page(saved, {
      ...saved,
      id: "handle-2",
      field: "retries",
      label: "Retries",
      extObj: JSON.stringify({ required: "0", defaultValue: "0", rule: "" }),
    }),
  );
  change(input, "0");
  save();
  await screen.findByText("retries");
  expect(addPluginHandle).toHaveBeenCalledTimes(1);
  const [payload] = addPluginHandle.mock.calls[0];
  expect(payload).toMatchObject({
    pluginId: saved.pluginId,
    field: "retries",
    label: "Retries",
    dataType: "1",
    type: "2",
    sort: 0,
  });
  expect(payload).not.toHaveProperty("id");
  expect(JSON.parse(payload.extObj)).toMatchObject({
    required: "0",
    defaultValue: "0",
  });
});

it("retains the draft and the saved value separately until an edit succeeds", async () => {
  await openList("edit");
  expect(screen.queryByText("SHENYU.SYSTEM.ADDDATA")).toBeNull();
  expect(screen.queryByText("SHENYU.COMMON.COPY")).toBeNull();
  const editor = await openEditor("SHENYU.SYSTEM.EDITOR");
  expect(findPluginHandle).toHaveBeenCalledWith({ id: saved.id });
  const input = editor.getByPlaceholderText("SHENYU.PLUGIN.DEFAULTVALUE");
  expect(input.value).toBe(options.defaultValue);
  const edited = { ...options, defaultValue: "45" };
  change(input, edited.defaultValue);
  updatePluginHandle
    .mockResolvedValueOnce({ code: 500, message: "Update rejected" })
    .mockResolvedValueOnce({ code: 200 });
  save();
  await screen.findByText("Update rejected");
  expect(
    screen.queryByText("SHENYU.COMMON.RESPONSE.UPDATE.SUCCESS"),
  ).toBeNull();
  expect(screen.getByPlaceholderText("SHENYU.PLUGIN.DEFAULTVALUE").value).toBe(
    "45",
  );
  expect(screen.getByText("30")).toBeTruthy();
  expect(getAllPluginHandles).toHaveBeenCalledTimes(1);
  expect(updatePluginHandle).toHaveBeenCalledTimes(1);
  const [payload] = updatePluginHandle.mock.calls[0];
  expect(payload).toMatchObject({
    id: saved.id,
    pluginId: saved.pluginId,
    field: saved.field,
  });
  expect(JSON.parse(payload.extObj)).toEqual(edited);

  getAllPluginHandles.mockResolvedValueOnce(
    page({ ...saved, extObj: JSON.stringify(edited) }),
  );
  save();
  await screen.findByText("45");
  expect(updatePluginHandle).toHaveBeenCalledTimes(2);
  expect(updatePluginHandle).toHaveBeenNthCalledWith(2, payload);
  expect(getAllPluginHandles).toHaveBeenCalledTimes(2);
  expect(addPluginHandle).not.toHaveBeenCalled();
});

it("lets an add-only user copy field settings without updating the source", async () => {
  await openList("add");
  expect(screen.queryByText("SHENYU.SYSTEM.EDITOR")).toBeNull();
  const editor = await openEditor("SHENYU.COMMON.COPY");
  const field = editor.getByPlaceholderText("SHENYU.PLUGIN.FIELD");
  expect(field.value).toBe(saved.field);
  change(field, "readTimeout");
  addPluginHandle.mockResolvedValueOnce({ code: 200 });
  getAllPluginHandles.mockResolvedValueOnce(
    page(saved, { ...saved, id: "handle-2", field: "readTimeout" }),
  );
  save();
  await screen.findByText("readTimeout");
  expect(screen.getByText(saved.field)).toBeTruthy();
  expect(updatePluginHandle).not.toHaveBeenCalled();
  expect(addPluginHandle).toHaveBeenCalledTimes(1);
  const [payload] = addPluginHandle.mock.calls[0];
  expect(payload).not.toHaveProperty("id");
  expect(payload).toMatchObject({
    pluginId: saved.pluginId,
    field: "readTimeout",
    label: saved.label,
  });
  expect(JSON.parse(payload.extObj)).toEqual(options);
});

it("shows search but no write actions with list permission alone", async () => {
  await openList("list");
  expect(screen.getByText("SHENYU.SYSTEM.SEARCH")).toBeTruthy();
  expect(screen.queryByText("SHENYU.SYSTEM.ADDDATA")).toBeNull();
  expect(screen.queryByText("SHENYU.SYSTEM.EDITOR")).toBeNull();
  expect(screen.queryByText("SHENYU.COMMON.COPY")).toBeNull();
  expect(screen.queryByText("SHENYU.COMMON.DELETE.NAME")).toBeNull();
});
