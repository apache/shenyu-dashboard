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
  asyncNamespacePlugin,
  deleteNamespacePlugin,
  fetchPluginHandleByPluginId,
  findNamespacePlugin,
  getAllNamespacePlugins,
  updateNamespacePlugin,
  updateNamespacePluginEnabled,
  updateNamespacePluginEnabledByNamespace,
} from "../services/api";
import model from "./namespacePlugin";

jest.mock("../components/ui/feedback", () => ({
  message: {
    success: jest.fn(),
    warn: jest.fn(),
  },
}));
jest.mock("../services/api", () => ({
  addPlugin: jest.fn(),
  addPluginResource: jest.fn(),
  asyncNamespacePlugin: jest.fn(),
  deleteNamespacePlugin: jest.fn(),
  fetchPluginHandleByPluginId: jest.fn(),
  findNamespacePlugin: jest.fn(),
  getAllNamespacePlugins: jest.fn(),
  updateNamespacePlugin: jest.fn(),
  updateNamespacePluginEnabled: jest.fn(),
  updateNamespacePluginEnabledByNamespace: jest.fn(),
}));
jest.mock("../utils/IntlUtils", () => ({
  getIntlContent: (key) => key,
}));

function drive(effect, params, response) {
  const call = jest.fn(() => response);
  const recorder = jest.fn();
  const iterator = effect(params, {
    call,
    put: recorder,
    select: (read) => read({ global: { currentNamespaceId: "ns-1" } }),
  });
  let step = iterator.next();
  while (!step.done) {
    step = iterator.next(step.value);
  }
  return { call, put: recorder };
}

it.each(["ns-1", "ns-2"])(
  "only saves rows belonging to the active namespace %s",
  (currentNamespaceId) => {
    const payload = { namespaceId: "ns-1", currentPage: 1, pageSize: 12 };
    const response = {
      code: 200,
      data: { page: { totalCount: 1 }, dataList: [{ id: "row-1" }] },
    };
    const put = jest.fn((action) => action);
    const gen = model.effects.fetch(
      { payload },
      {
        call: () => response,
        put,
        select: (read) => read({ global: { currentNamespaceId } }),
      },
    );
    let step = gen.next();
    while (!step.done) step = gen.next(step.value);
    if (currentNamespaceId === payload.namespaceId)
      expect(put).toHaveBeenCalledWith(
        expect.objectContaining({ type: "savePlugins" }),
      );
    else expect(put).not.toHaveBeenCalled();
  },
);

it("maps namespace plugin rows with stable keys and the reported total", () => {
  const payload = { namespaceId: "ns-1", currentPage: 2, pageSize: 12 };
  const { call, put } = drive(
    model.effects.fetch,
    { payload },
    {
      code: 200,
      data: {
        page: { totalCount: 2 },
        dataList: [{ id: "np-1" }, { id: "np-2" }],
      },
    },
  );

  expect(call).toHaveBeenCalledWith(getAllNamespacePlugins, payload);
  expect(put).toHaveBeenCalledWith({
    type: "savePlugins",
    payload: {
      total: 2,
      dataList: [
        { id: "np-1", key: "np-1" },
        { id: "np-2", key: "np-2" },
      ],
    },
  });
});

it("keeps the listed plugins when loading them fails", () => {
  const { put } = drive(
    model.effects.fetch,
    { payload: { namespaceId: "ns-1", currentPage: 1 } },
    { code: 500, data: null, message: "unavailable" },
  );

  expect(put).not.toHaveBeenCalled();
});

it("hands the requested namespace plugin to its editor", () => {
  const callback = jest.fn();
  const { call } = drive(
    model.effects.fetchItem,
    { payload: { id: "np-1", namespaceId: "ns-1" }, callback },
    { code: 200, data: { id: "np-1", name: "divide" } },
  );

  expect(call).toHaveBeenCalledWith(findNamespacePlugin, {
    id: "np-1",
    namespaceId: "ns-1",
  });
  expect(callback).toHaveBeenCalledWith({ id: "np-1", name: "divide" });
});

it("does not open the editor for a failed namespace plugin lookup", () => {
  const callback = jest.fn();
  drive(
    model.effects.fetchItem,
    { payload: { id: "missing", namespaceId: "ns-1" }, callback },
    { code: 404, message: "not found" },
  );

  expect(callback).not.toHaveBeenCalled();
});

it.each([
  {
    action: "add",
    effect: model.effects.add,
    api: addPlugin,
    key: "ADD",
  },
  {
    action: "update",
    effect: model.effects.update,
    api: updateNamespacePlugin,
    key: "UPDATE",
  },
  {
    action: "delete",
    effect: model.effects.delete,
    api: deleteNamespacePlugin,
    key: "DELETE",
  },
  {
    action: "enable",
    effect: model.effects.updateEn,
    api: updateNamespacePluginEnabled,
    key: "UPDATE",
  },
  {
    action: "enable by namespace",
    effect: model.effects.updateEnByNamespace,
    api: updateNamespacePluginEnabledByNamespace,
    key: "UPDATE",
  },
])(
  "confirms a successful $action and reloads the page",
  ({ effect, api, key }) => {
    const callback = jest.fn();
    const payload = { id: "np-1", namespaceId: "ns-1" };
    const fetchValue = { name: "divide", currentPage: 1, namespaceId: "ns-1" };
    const { call, put } = drive(
      effect,
      { payload, callback, fetchValue },
      { code: 200 },
    );

    expect(call).toHaveBeenCalledWith(api, payload);
    expect(message.success).toHaveBeenCalledWith(
      `SHENYU.COMMON.RESPONSE.${key}.SUCCESS`,
    );
    expect(callback).toHaveBeenCalledTimes(1);
    expect(put).toHaveBeenCalledWith({ type: "reload", fetchValue });
  },
);

it.each([
  { action: "add", effect: model.effects.add, api: addPlugin },
  {
    action: "update",
    effect: model.effects.update,
    api: updateNamespacePlugin,
  },
  {
    action: "delete",
    effect: model.effects.delete,
    api: deleteNamespacePlugin,
  },
  {
    action: "enable",
    effect: model.effects.updateEn,
    api: updateNamespacePluginEnabled,
  },
  {
    action: "enable by namespace",
    effect: model.effects.updateEnByNamespace,
    api: updateNamespacePluginEnabledByNamespace,
  },
])("keeps the editor open after a rejected $action", ({ effect }) => {
  const callback = jest.fn();
  const payload = { id: "np-1", namespaceId: "ns-1" };
  const { put } = drive(
    effect,
    { payload, callback, fetchValue: { currentPage: 1 } },
    { code: 500, message: "rejected" },
  );

  expect(message.warn).toHaveBeenCalledWith("rejected");
  expect(message.success).not.toHaveBeenCalled();
  expect(callback).not.toHaveBeenCalled();
  expect(put).not.toHaveBeenCalled();
});

it("skips the reload when an update has no page filters", () => {
  const callback = jest.fn();
  const { put } = drive(
    model.effects.update,
    { payload: { id: "np-1" }, callback },
    { code: 200 },
  );

  expect(callback).toHaveBeenCalledTimes(1);
  expect(put).not.toHaveBeenCalled();
});

it("confirms a successful namespace sync", () => {
  const payload = { namespaceId: "ns-1", pluginNames: ["divide"] };
  const { call } = drive(model.effects.asyncAll, { payload }, { code: 200 });

  expect(call).toHaveBeenCalledWith(asyncNamespacePlugin, payload);
  expect(message.success).toHaveBeenCalledWith(
    "SHENYU.COMMON.RESPONSE.SYNC.SUCCESS",
  );
});

it("warns instead of confirming a failed namespace sync", () => {
  drive(
    model.effects.asyncAll,
    { payload: { namespaceId: "ns-1" } },
    { code: 500, message: "rejected" },
  );

  expect(message.success).not.toHaveBeenCalled();
  expect(message.warn).toHaveBeenCalledWith("rejected");
});

it("passes the plugin handle response to the caller", () => {
  const callback = jest.fn();
  const response = { code: 200, data: { handle: [] } };
  const { call } = drive(
    model.effects.fetchByPluginId,
    { payload: { pluginId: "divide", type: "3" }, callback },
    response,
  );

  expect(call).toHaveBeenCalledWith(fetchPluginHandleByPluginId, {
    pluginId: "divide",
    type: "3",
  });
  expect(callback).toHaveBeenCalledWith(response);
});

it("does not call back for a failed handle lookup", () => {
  const callback = jest.fn();
  drive(
    model.effects.fetchByPluginId,
    { payload: { pluginId: "divide", type: "3" }, callback },
    { code: 404, message: "not found" },
  );

  expect(callback).not.toHaveBeenCalled();
});

it("attaches a plugin resource only after a successful save", () => {
  const callback = jest.fn();
  const payload = { pluginId: "divide", resourceId: "r-1" };
  const { call } = drive(
    model.effects.createPluginResource,
    { payload, callback },
    { code: 200 },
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

it("reloads with only the namespace plugin filters", () => {
  const fetchValue = {
    name: "divide",
    currentPage: 2,
    enabled: true,
    pageSize: 12,
    namespaceId: "ns-1",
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
      enabled: true,
      currentPage: 2,
      pageSize: 12,
      namespaceId: "ns-1",
    },
  });
});

it("keeps unrelated state when a page loads", () => {
  const next = model.reducers.savePlugins(
    { namespacePluginList: [], total: 0, extra: "keep" },
    {
      payload: {
        total: 1,
        dataList: [{ id: "np-1" }],
      },
    },
  );

  expect(next).toEqual({
    namespacePluginList: [{ id: "np-1" }],
    total: 1,
    extra: "keep",
  });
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
