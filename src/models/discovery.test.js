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
  addProxySelector,
  bindingSelector,
  deleteDiscovery,
  deleteProxySelector,
  fetchProxySelector,
  getDiscoveryTypeEnums,
  postDiscoveryInsertOrUpdate,
  refreshProxySelector,
  updateDiscoveryUpstream,
  updateProxySelector,
} from "../services/api";
import model from "./discovery";

jest.mock("../components/ui/feedback", () => ({
  message: {
    success: jest.fn(),
    warn: jest.fn(),
  },
}));
jest.mock("../services/api", () => ({
  addProxySelector: jest.fn(),
  bindingSelector: jest.fn(),
  deleteDiscovery: jest.fn(),
  deleteProxySelector: jest.fn(),
  fetchProxySelector: jest.fn(),
  getDiscovery: jest.fn(),
  getDiscoveryTypeEnums: jest.fn(),
  postDiscoveryInsertOrUpdate: jest.fn(),
  refreshProxySelector: jest.fn(),
  updateDiscoveryUpstream: jest.fn(),
  updateProxySelector: jest.fn(),
}));
jest.mock("../utils/IntlUtils", () => ({
  getIntlContent: (key) => key,
}));

const put = (action) => ({ type: "put", action });

function drive(effect, params, response) {
  const call = jest.fn(() => response);
  const recorder = jest.fn();
  const iterator = effect(params, { call, put: recorder });
  let step = iterator.next();
  while (!step.done) {
    step = iterator.next(step.value);
  }
  return { call, put: recorder };
}

it("preserves namespaceId when reloading proxy selectors", () => {
  const fetchValue = {
    name: "tcp-demo",
    currentPage: 2,
    pageSize: 20,
    namespaceId: "namespace-1",
  };
  const generator = model.effects.reload({ fetchValue }, { put });

  expect(generator.next().value).toEqual(
    put({
      type: "fetchProxySelectors",
      payload: fetchValue,
    }),
  );
  expect(generator.next().done).toBe(true);
});

it("reloads with an empty name and drops unrelated filters", () => {
  const fetchValue = {
    currentPage: 2,
    pageSize: 20,
    namespaceId: "namespace-1",
    sort: "drop",
  };
  const generator = model.effects.reload({ fetchValue }, { put });

  expect(generator.next().value).toEqual(
    put({
      type: "fetchProxySelectors",
      payload: {
        name: "",
        currentPage: 2,
        pageSize: 20,
        namespaceId: "namespace-1",
      },
    }),
  );
});

it("saves the proxy selector page with its reported total", () => {
  const { call, put: recorder } = drive(
    model.effects.fetchProxySelectors,
    { payload: { currentPage: 1, namespaceId: "ns-1" } },
    {
      code: 200,
      data: {
        page: { totalCount: 3 },
        dataList: [{ id: "s-1" }],
      },
    },
  );

  expect(call).toHaveBeenCalledWith(fetchProxySelector, {
    currentPage: 1,
    namespaceId: "ns-1",
  });
  expect(recorder).toHaveBeenCalledWith({
    type: "saveProxySelectors",
    payload: { total: 3, dataList: [{ id: "s-1" }] },
  });
});

it("keeps the listed proxy selectors when the request fails", () => {
  const { put: recorder } = drive(
    model.effects.fetchProxySelectors,
    { payload: { currentPage: 1, namespaceId: "ns-1" } },
    { code: 500, message: "unavailable" },
  );

  expect(recorder).not.toHaveBeenCalled();
});

it("saves the discovery type enums only on success", () => {
  const success = drive(
    model.effects.fetchEnumType,
    { payload: { namespaceId: "ns-1" } },
    { code: 200, data: [{ name: "zookeeper" }] },
  );

  expect(success.call).toHaveBeenCalledWith(getDiscoveryTypeEnums, {
    namespaceId: "ns-1",
  });
  expect(success.put).toHaveBeenCalledWith({
    type: "saveEnumTypes",
    payload: { data: [{ name: "zookeeper" }] },
  });

  const rejected = drive(
    model.effects.fetchEnumType,
    { payload: { namespaceId: "ns-1" } },
    { code: 500, message: "unavailable" },
  );
  expect(rejected.put).not.toHaveBeenCalled();
});

it.each([
  ["add", model.effects.add, addProxySelector],
  ["update", model.effects.update, updateProxySelector],
])(
  "confirms a successful selector %s and reloads the page",
  (name, effect, api) => {
    const callback = jest.fn();
    const fetchValue = {
      name: "tcp-demo",
      currentPage: 2,
      namespaceId: "ns-1",
    };
    const { call, put: recorder } = drive(
      effect,
      { payload: { id: "s-1" }, callback, fetchValue },
      { code: 200, data: null },
    );

    expect(call).toHaveBeenCalledWith(api, { id: "s-1" });
    expect(message.success).toHaveBeenCalledWith(
      `SHENYU.COMMON.RESPONSE.${name.toUpperCase()}.SUCCESS`,
    );
    expect(callback).toHaveBeenCalledTimes(1);
    expect(recorder).toHaveBeenCalledWith({ type: "reload", fetchValue });
  },
);

it.each([
  { action: "add", effect: model.effects.add, api: addProxySelector },
  { action: "update", effect: model.effects.update, api: updateProxySelector },
  { action: "delete", effect: model.effects.delete, api: deleteProxySelector },
])(
  "does not reload or confirm after a rejected selector $action",
  ({ effect, api }) => {
    const callback = jest.fn();
    const fetchValue = {
      name: "tcp-demo",
      currentPage: 1,
      namespaceId: "ns-1",
    };
    const { call, put: recorder } = drive(
      effect,
      { payload: { list: ["s-1"] }, callback, fetchValue },
      { code: 500, message: "rejected" },
    );

    expect(call).toHaveBeenCalledWith(api, expect.anything());
    expect(message.warn).toHaveBeenCalledWith("rejected");
    expect(message.success).not.toHaveBeenCalled();
    expect(callback).not.toHaveBeenCalled();
    expect(recorder).not.toHaveBeenCalled();
  },
);

it("deletes only the selected proxy selectors and updates the pager on success", () => {
  const fetchValue = { currentPage: 1, pageSize: 6, namespaceId: "ns-1" };
  const { call, put: recorder } = drive(
    model.effects.delete,
    {
      payload: { list: ["s-1", "s-2"], namespaceId: "ns-1" },
      fetchValue,
    },
    { code: 200, data: null },
  );

  expect(call).toHaveBeenCalledWith(deleteProxySelector, {
    list: ["s-1", "s-2"],
  });
  expect(recorder).toHaveBeenCalledWith({
    type: "setCurrentPage",
    payload: expect.objectContaining({ currentPage: 1, pageSize: 6 }),
  });
  expect(recorder).toHaveBeenCalledWith({ type: "reload", fetchValue });
});

it("hands the saved discovery configuration to the caller", () => {
  const callback = jest.fn();
  const configuration = { discoveryType: "zookeeper" };
  const payload = { discoveryType: "zookeeper" };
  const { call } = drive(
    model.effects.set,
    { payload, callback },
    { code: 200, data: configuration },
  );

  expect(call).toHaveBeenCalledWith(postDiscoveryInsertOrUpdate, payload);
  expect(message.success).toHaveBeenCalledWith(
    "SHENYU.COMMON.RESPONSE.CONFIGURATION.SUCCESS",
  );
  expect(callback).toHaveBeenCalledWith(configuration);
});

it("does not accept a rejected discovery configuration", () => {
  const callback = jest.fn();
  drive(
    model.effects.set,
    { payload: { discoveryType: "zookeeper" }, callback },
    { code: 400, message: "rejected" },
  );

  expect(callback).not.toHaveBeenCalled();
  expect(message.warn).toHaveBeenCalledWith("rejected");
});

it("confirms a successful discovery refresh", () => {
  const payload = { id: "d-1", namespaceId: "ns-1" };
  const { call } = drive(
    model.effects.refresh,
    { payload },
    { code: 200, data: null },
  );

  expect(call).toHaveBeenCalledWith(refreshProxySelector, payload);
  expect(message.success).toHaveBeenCalledWith(
    "SHENYU.COMMON.RESPONSE.REFRESH.SUCCESS",
  );
});

it("warns instead of confirming a failed discovery refresh", () => {
  drive(
    model.effects.refresh,
    { payload: { id: "d-1", namespaceId: "ns-1" } },
    { code: 500, message: "rejected" },
  );

  expect(message.success).not.toHaveBeenCalled();
  expect(message.warn).toHaveBeenCalledWith("rejected");
});

it("deletes a discovery configuration and reports failures", () => {
  const payload = { id: "d-1", namespaceId: "ns-1" };
  const success = drive(
    model.effects.deleteConfig,
    { payload },
    { code: 200, data: null },
  );

  expect(success.call).toHaveBeenCalledWith(deleteDiscovery, payload);
  expect(message.success).toHaveBeenCalledWith(
    "SHENYU.COMMON.RESPONSE.DELETE.SUCCESS",
  );

  jest.clearAllMocks();
  drive(
    model.effects.deleteConfig,
    { payload },
    { code: 500, message: "rejected" },
  );
  expect(message.success).not.toHaveBeenCalled();
  expect(message.warn).toHaveBeenCalledWith("rejected");
});

it("warns only when binding a selector fails", () => {
  const payload = { selectorId: "s-1", discoveryHandlerId: "d-1" };
  const { call } = drive(
    model.effects.bindSelector,
    { payload },
    { code: 200 },
  );

  expect(call).toHaveBeenCalledWith(bindingSelector, payload);
  expect(message.warn).not.toHaveBeenCalled();

  drive(
    model.effects.bindSelector,
    { payload },
    { code: 500, message: "rejected" },
  );
  expect(message.warn).toHaveBeenCalledWith("rejected");
});

it("sends discovery handler id and upstreams to the upstream endpoint", () => {
  const upstreams = [{ url: "http://example.invalid:8080" }];
  const { call } = drive(
    model.effects.updateDiscoveryUpstream,
    { payload: { discoveryHandlerId: "d-1", upstreams } },
    { code: 200, data: null },
  );

  expect(call).toHaveBeenCalledWith(updateDiscoveryUpstream, "d-1", upstreams);

  drive(
    model.effects.updateDiscoveryUpstream,
    { payload: { discoveryHandlerId: "d-1", upstreams } },
    { code: 500, message: "rejected" },
  );
  expect(message.warn).toHaveBeenCalledWith("rejected");
});

it("saves page state and enum types in the reducers", () => {
  expect(
    model.reducers.saveProxySelectors(
      { totalPage: 0, proxySelectorList: [], currentPage: 1 },
      { payload: { total: 4, dataList: [{ id: "s-1" }] } },
    ),
  ).toEqual({
    totalPage: 4,
    proxySelectorList: [{ id: "s-1" }],
    currentPage: 1,
  });

  expect(
    model.reducers.saveEnumTypes(
      { typeEnums: [] },
      { payload: { data: [{ name: "zookeeper" }] } },
    ),
  ).toEqual({ typeEnums: [{ name: "zookeeper" }] });

  expect(
    model.reducers.setCurrentPage(
      { currentPage: 1, pageSize: 6 },
      { payload: { currentPage: 2, pageSize: 20 } },
    ),
  ).toEqual({ currentPage: 2, pageSize: 20 });
});
