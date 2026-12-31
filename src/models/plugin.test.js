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

import { message } from "../components/ui/feedback";
import {
  addPlugin,
  addPluginResource,
  deletePlugin,
  fetchPluginHandleByPluginId,
  findPlugin,
  generatePlugin,
  getAllPlugins,
  updatePlugin,
  updatepluginEnabled,
} from "../services/api";
import model from "./plugin";

jest.mock("../components/ui/feedback", () => ({
  message: {
    success: jest.fn(),
    warn: jest.fn(),
  },
}));
jest.mock("../services/api", () => ({
  addPlugin: jest.fn(),
  addPluginResource: jest.fn(),
  deletePlugin: jest.fn(),
  fetchPluginHandleByPluginId: jest.fn(),
  findPlugin: jest.fn(),
  generatePlugin: jest.fn(),
  getAllPlugins: jest.fn(),
  updatePlugin: jest.fn(),
  updatepluginEnabled: jest.fn(),
}));
jest.mock("../utils/IntlUtils", () => ({
  getIntlContent: (key) => key,
}));

function drive(effect, params, response) {
  const call = jest.fn(() => response);
  const put = jest.fn();
  const iterator = effect(params, { call, put });
  let step = iterator.next();
  while (!step.done) {
    step = iterator.next(step.value);
  }
  return { call, put };
}

it("keeps all template filters when reloading", () => {
  const fetchValue = {
    name: "demo",
    role: "Proxy",
    namespaceId: "ns-1",
    enabled: false,
    currentPage: 2,
    pageSize: 20,
  };
  const put = (action) => action;
  const gen = model.effects.reload({ fetchValue }, { put });
  expect(gen.next().value).toEqual({ type: "fetch", payload: fetchValue });
});

it("maps plugin rows with stable keys and the reported total", () => {
  const { call, put } = drive(
    model.effects.fetch,
    { payload: { name: "divide", currentPage: 1, pageSize: 12 } },
    {
      code: 200,
      data: {
        page: { totalCount: 2 },
        dataList: [{ id: "p-1" }, { id: "p-2" }],
      },
    },
  );

  expect(call).toHaveBeenCalledWith(getAllPlugins, {
    name: "divide",
    currentPage: 1,
    pageSize: 12,
  });
  expect(put).toHaveBeenCalledWith({
    type: "savePlugins",
    payload: {
      total: 2,
      dataList: [
        { id: "p-1", key: "p-1" },
        { id: "p-2", key: "p-2" },
      ],
    },
  });
});

it("keeps the displayed plugins when the list request is rejected", () => {
  const { put } = drive(
    model.effects.fetch,
    { payload: { currentPage: 1, pageSize: 12 } },
    { code: 500, message: "unavailable" },
  );

  expect(put).not.toHaveBeenCalled();
});

it("hands the requested plugin to its editor", () => {
  const callback = jest.fn();
  const { call } = drive(
    model.effects.fetchItem,
    { payload: { id: "p-1" }, callback },
    { code: 200, data: { id: "p-1", name: "divide" } },
  );

  expect(call).toHaveBeenCalledWith(findPlugin, { id: "p-1" });
  expect(callback).toHaveBeenCalledWith({ id: "p-1", name: "divide" });
});

it("does not open the editor for a failed plugin lookup", () => {
  const callback = jest.fn();
  drive(
    model.effects.fetchItem,
    { payload: { id: "missing" }, callback },
    { code: 404, message: "not found" },
  );

  expect(callback).not.toHaveBeenCalled();
});

it.each([
  ["add", model.effects.add, addPlugin],
  ["update", model.effects.update, updatePlugin],
])(
  "confirms a successful %s and reloads the current page",
  (name, effect, api) => {
    const callback = jest.fn();
    const fetchValue = { name: "divide", currentPage: 2, pageSize: 12 };
    const { call, put } = drive(
      effect,
      { payload: { id: "p-1" }, callback, fetchValue },
      { code: 200, data: null },
    );

    expect(call).toHaveBeenCalledWith(api, { id: "p-1" });
    expect(message.success).toHaveBeenCalledWith(
      `SHENYU.COMMON.RESPONSE.${name.toUpperCase()}.SUCCESS`,
    );
    expect(callback).toHaveBeenCalledTimes(1);
    expect(put).toHaveBeenCalledWith({ type: "reload", fetchValue });
  },
);

it.each([
  { action: "add", effect: model.effects.add, api: addPlugin },
  { action: "update", effect: model.effects.update, api: updatePlugin },
  { action: "delete", effect: model.effects.delete, api: deletePlugin },
])(
  "keeps the editor open and does not reload after a rejected $action",
  ({ effect, api }) => {
    const callback = jest.fn();
    const fetchValue = { name: "divide", currentPage: 1, pageSize: 12 };
    const { call, put } = drive(
      effect,
      { payload: { list: ["p-1"] }, callback, fetchValue },
      { code: 500, message: "rejected" },
    );

    expect(call).toHaveBeenCalledWith(api, expect.anything());
    expect(message.warn).toHaveBeenCalledWith("rejected");
    expect(message.success).not.toHaveBeenCalled();
    expect(callback).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
  },
);

it("sends only the selected plugin ids when deleting", () => {
  const { call } = drive(
    model.effects.delete,
    {
      payload: { list: ["p-1", "p-2"], name: "ignored" },
      callback: jest.fn(),
      fetchValue: { currentPage: 1, pageSize: 12 },
    },
    { code: 200, data: null },
  );

  expect(call).toHaveBeenCalledWith(deletePlugin, { list: ["p-1", "p-2"] });
});

it("skips the page reload when no filters were supplied to update", () => {
  const callback = jest.fn();
  const { put } = drive(
    model.effects.update,
    { payload: { id: "p-1" }, callback },
    { code: 200, data: null },
  );

  expect(callback).toHaveBeenCalledTimes(1);
  expect(put).not.toHaveBeenCalled();
});

it("keeps the switch position when the plugin status update is rejected", () => {
  const payload = { id: "p-1", enabled: false };
  const { put } = drive(
    model.effects.changeStatus,
    { payload },
    { code: 500, message: "rejected" },
  );

  expect(message.warn).toHaveBeenCalledWith("rejected");
  expect(message.success).not.toHaveBeenCalled();
  expect(put).not.toHaveBeenCalled();
});

it("applies the new switch position after a successful status update", () => {
  const payload = { id: "p-1", enabled: false };
  const { call, put } = drive(
    model.effects.changeStatus,
    { payload },
    { code: 200, data: null },
  );

  expect(call).toHaveBeenCalledWith(updatePlugin, payload);
  expect(put).toHaveBeenCalledWith({ type: "updatePlugins", payload });
});

it("sends the enabled flag through the dedicated endpoint", () => {
  const callback = jest.fn();
  const payload = { list: ["p-1"], enabled: true };
  const fetchValue = { currentPage: 1, pageSize: 12 };
  const { call, put } = drive(
    model.effects.updateEn,
    { payload, callback, fetchValue },
    { code: 200, data: null },
  );

  expect(call).toHaveBeenCalledWith(updatepluginEnabled, payload);
  expect(callback).toHaveBeenCalledTimes(1);
  expect(put).toHaveBeenCalledWith({ type: "reload", fetchValue });
});

it("attaches a plugin resource only after a successful save", () => {
  const callback = jest.fn();
  const payload = { pluginId: "divide", resourceId: "r-1" };
  const { call } = drive(
    model.effects.createPluginResource,
    { payload, callback },
    { code: 200, data: null },
  );

  expect(call).toHaveBeenCalledWith(addPluginResource, payload);
  expect(callback).toHaveBeenCalledTimes(1);

  const rejected = jest.fn();
  drive(
    model.effects.createPluginResource,
    { payload, callback: rejected },
    { code: 500, message: "rejected" },
  );
  expect(rejected).not.toHaveBeenCalled();
});

it("confirms a generated plugin configuration without requiring a callback", () => {
  const fetchValue = { currentPage: 1, pageSize: 12 };
  const { call, put } = drive(
    model.effects.generate,
    { payload: { name: "divide" }, fetchValue },
    { code: 200, data: null },
  );

  expect(call).toHaveBeenCalledWith(generatePlugin, { name: "divide" });
  expect(message.success).toHaveBeenCalledWith(
    "SHENYU.COMMON.RESPONSE.ADD.SUCCESS",
  );
  expect(put).toHaveBeenCalledWith({ type: "reload", fetchValue });
});

it("reports a rejected plugin generation without reloading", () => {
  const { put } = drive(
    model.effects.generate,
    { payload: { name: "divide" }, fetchValue: { currentPage: 1 } },
    { code: 500, message: "rejected" },
  );

  expect(message.warn).toHaveBeenCalledWith("rejected");
  expect(put).not.toHaveBeenCalled();
});

it("passes the plugin handle response to the caller", () => {
  const callback = jest.fn();
  const response = { code: 200, data: { handle: [] } };
  const { call } = drive(
    model.effects.fetchByPluginId,
    { payload: { pluginId: "divide" }, callback },
    response,
  );

  expect(call).toHaveBeenCalledWith(fetchPluginHandleByPluginId, {
    pluginId: "divide",
  });
  expect(callback).toHaveBeenCalledWith(response);
});

it("drops unrelated query fields when reloading", () => {
  const fetchValue = {
    name: "divide",
    role: "Proxy",
    namespaceId: "ns-1",
    enabled: true,
    currentPage: 2,
    pageSize: 20,
    sort: "drop",
  };
  const put = jest.fn();
  const iterator = model.effects.reload({ fetchValue }, { put });

  iterator.next();
  expect(iterator.next().done).toBe(true);
  expect(put).toHaveBeenCalledTimes(1);
  expect(put).toHaveBeenCalledWith({
    type: "fetch",
    payload: {
      name: "divide",
      role: "Proxy",
      namespaceId: "ns-1",
      enabled: true,
      currentPage: 2,
      pageSize: 20,
    },
  });
});

it("flips only the matching plugin when a status update lands", () => {
  const next = model.reducers.updatePlugins(
    {
      total: 2,
      pluginList: [
        { id: "p-1", name: "divide", enabled: true },
        { id: "p-2", name: "dubbo", enabled: true },
      ],
    },
    { payload: { id: "p-1", enabled: false } },
  );

  expect(next.pluginList).toEqual([
    { id: "p-1", name: "divide", enabled: false },
    { id: "p-2", name: "dubbo", enabled: true },
  ]);
});

it("passes an admin rejection back to the open form", () => {
  const onError = jest.fn();
  drive(
    model.effects.update,
    { payload: { id: "1" }, callback: jest.fn(), onError, fetchValue: {} },
    { code: 400, message: "Order conflict" },
  );
  expect(onError).toHaveBeenCalledWith("Order conflict");
});
