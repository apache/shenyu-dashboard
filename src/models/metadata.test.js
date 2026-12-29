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

import { runSaga } from "redux-saga";
import * as effects from "redux-saga/effects";
import model from "./metadata";
import { getAllMetadata } from "../services/api";

jest.mock("../services/api", () => ({
  addMetadata: jest.fn(),
  deleteMetadata: jest.fn(),
  findMetadata: jest.fn(),
  getAllMetadata: jest.fn(),
  syncData: jest.fn(),
  updateEnabled: jest.fn(),
  updateMetadata: jest.fn(),
}));
jest.mock("../utils/IntlUtils", () => ({
  getIntlContent: (key) => key,
}));

const put = (action) => ({ type: "put", action });

it("preserves the path filter when reloading metadata", () => {
  const fetchValue = {
    path: "/api/orders",
    currentPage: 3,
    pageSize: 20,
    namespaceId: "namespace-1",
  };
  const generator = model.effects.reload({ fetchValue }, { put });

  expect(generator.next().value).toEqual(
    put({
      type: "fetch",
      payload: fetchValue,
    }),
  );
  expect(generator.next().done).toBe(true);
});

function setup() {
  const state = {
    global: { currentNamespaceId: "namespace-1" },
    metadata: model.state,
  };
  const environment = {
    getState: () => state,
    dispatch(action) {
      state.metadata = model.reducers[action.type](state.metadata, action);
    },
  };
  function fetchPage(path, namespaceId = "namespace-1") {
    const payload = { namespaceId, path, currentPage: 1, pageSize: 12 };
    return runSaga(environment, model.effects.fetch, { payload }, effects).done;
  }
  return { state, fetchPage };
}

function response(path, totalCount = 1) {
  return {
    code: 200,
    data: { page: { totalCount }, dataList: [{ id: "record-1", path }] },
  };
}

it("keeps the latest metadata rows and total when searches finish out of order", async () => {
  const { state, fetchPage } = setup();
  const first = Promise.withResolvers();
  const second = Promise.withResolvers();
  getAllMetadata
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(second.promise);

  const older = fetchPage("/order");
  const newer = fetchPage("/orders");
  second.resolve(response("/orders"));
  await newer;
  const expected = {
    userList: [{ id: "record-1", key: "record-1", path: "/orders" }],
    total: 1,
  };
  expect(state.metadata).toMatchObject(expected);

  first.resolve(response("/order-history", 20));
  await older;
  expect(state.metadata).toMatchObject(expected);
});

it("ignores a page response after switching namespaces", async () => {
  const { state, fetchPage } = setup();
  const pending = Promise.withResolvers();
  getAllMetadata.mockReturnValueOnce(pending.promise);
  const request = fetchPage("/orders");
  state.global.currentNamespaceId = "namespace-2";
  pending.resolve(response("/orders"));
  await request;
  expect(state.metadata.userList).toEqual([]);
  expect(state.metadata.total).toBe(0);
});

it("keeps the active search when a previous namespace triggers a late reload", async () => {
  const { state, fetchPage } = setup();
  const pending = Promise.withResolvers();
  getAllMetadata.mockReturnValueOnce(pending.promise);
  const request = fetchPage("/orders");
  await fetchPage("", "namespace-2");
  expect(getAllMetadata).toHaveBeenCalledTimes(1);
  pending.resolve(response("/orders"));
  await request;
  expect(state.metadata.userList[0].path).toBe("/orders");
});
