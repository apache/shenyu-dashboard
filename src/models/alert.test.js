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
  addAlertReceiver,
  deleteAlertReceivers,
  fetchAlertReport,
  getAlertReceiverDetail,
  getAlertReceivers,
  updateAlertReceiver,
} from "../services/api";
import model from "./alert";

jest.mock("../components/ui/feedback", () => ({
  message: {
    success: jest.fn(),
    warn: jest.fn(),
  },
}));
jest.mock("../services/api", () => ({
  addAlertReceiver: jest.fn(),
  deleteAlertReceivers: jest.fn(),
  fetchAlertReport: jest.fn(),
  getAlertReceiverDetail: jest.fn(),
  getAlertReceivers: jest.fn(),
  updateAlertReceiver: jest.fn(),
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

it("reloads alert receivers with the active namespace", () => {
  const fetchValue = {
    currentPage: 2,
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

it("saves the receiver page with its total", () => {
  const payload = { currentPage: 1, pageSize: 12, namespaceId: "ns-1" };
  const data = {
    dataList: [{ id: "receiver-1" }],
    page: { totalCount: 1 },
  };
  const { call, put: recorder } = drive(
    model.effects.fetch,
    { payload },
    { code: 200, data },
  );

  expect(call).toHaveBeenCalledWith(getAlertReceivers, payload);
  expect(recorder).toHaveBeenCalledWith({ type: "save", payload: data });
});

it("keeps the listed receivers when the load fails", () => {
  const { put: recorder } = drive(
    model.effects.fetch,
    { payload: { currentPage: 1, pageSize: 12, namespaceId: "ns-1" } },
    { code: 500, data: null, message: "unavailable" },
  );

  expect(recorder).not.toHaveBeenCalled();
});

it("hands the requested receiver to its editor", () => {
  const callback = jest.fn();
  const { call } = drive(
    model.effects.fetchItem,
    { payload: { id: "receiver-1" }, callback },
    { code: 200, data: { id: "receiver-1", name: "ops" } },
  );

  expect(call).toHaveBeenCalledWith(getAlertReceiverDetail, {
    id: "receiver-1",
  });
  expect(callback).toHaveBeenCalledWith({ id: "receiver-1", name: "ops" });
});

it("does not open the editor for a failed receiver lookup", () => {
  const callback = jest.fn();
  drive(
    model.effects.fetchItem,
    { payload: { id: "missing" }, callback },
    { code: 404, message: "not found" },
  );

  expect(callback).not.toHaveBeenCalled();
});

it.each([
  ["add", model.effects.add, addAlertReceiver],
  ["update", model.effects.update, updateAlertReceiver],
])("confirms a successful receiver %s", (name, effect, api) => {
  const callback = jest.fn();
  const payload = { id: "receiver-1", name: "ops" };
  const { call } = drive(effect, { payload, callback }, { code: 200 });

  expect(call).toHaveBeenCalledWith(api, payload);
  expect(message.success).toHaveBeenCalledWith(
    `SHENYU.COMMON.RESPONSE.${name.toUpperCase()}.SUCCESS`,
  );
  expect(callback).toHaveBeenCalledTimes(1);
});

it.each([
  ["add", model.effects.add, addAlertReceiver],
  ["update", model.effects.update, updateAlertReceiver],
])(
  "keeps the receiver editor open after a rejected %s",
  (name, effect, api) => {
    const callback = jest.fn();
    const payload = { id: "receiver-1" };
    const { call } = drive(
      effect,
      { payload, callback },
      { code: 500, message: "rejected" },
    );

    expect(call).toHaveBeenCalledWith(api, payload);
    expect(message.warn).toHaveBeenCalledWith("rejected");
    expect(message.success).not.toHaveBeenCalled();
    expect(callback).not.toHaveBeenCalled();
  },
);

it("deletes the selected receivers and reloads the current page", () => {
  const callback = jest.fn();
  const fetchValue = { currentPage: 2, pageSize: 12, namespaceId: "ns-1" };
  const { call, put: recorder } = drive(
    model.effects.delete,
    {
      payload: { list: ["receiver-1", "receiver-2"], name: "ignored" },
      callback,
      fetchValue,
    },
    { code: 200 },
  );

  expect(call).toHaveBeenCalledWith(deleteAlertReceivers, {
    list: ["receiver-1", "receiver-2"],
  });
  expect(message.success).toHaveBeenCalledWith(
    "SHENYU.COMMON.RESPONSE.DELETE.SUCCESS",
  );
  expect(callback).toHaveBeenCalledTimes(1);
  expect(recorder).toHaveBeenCalledWith({ type: "reload", fetchValue });
});

it("keeps the receiver list and selection after a rejected delete", () => {
  const callback = jest.fn();
  const { call, put: recorder } = drive(
    model.effects.delete,
    {
      payload: { list: ["receiver-1"] },
      callback,
      fetchValue: { currentPage: 1, pageSize: 12, namespaceId: "ns-1" },
    },
    { code: 500, message: "rejected" },
  );

  expect(call).toHaveBeenCalledWith(deleteAlertReceivers, {
    list: ["receiver-1"],
  });
  expect(message.warn).toHaveBeenCalledWith("rejected");
  expect(message.success).not.toHaveBeenCalled();
  expect(callback).not.toHaveBeenCalled();
  expect(recorder).not.toHaveBeenCalled();
});

it("confirms a successful test notification", () => {
  const payload = { id: "receiver-1" };
  const { call } = drive(
    model.effects.sendTest,
    { payload },
    { code: 200, data: null },
  );

  expect(call).toHaveBeenCalledWith(fetchAlertReport, payload);
  expect(message.success).toHaveBeenCalledWith(
    "SHENYU.SYSTEM.ALERT.SEND_SUCCESS",
  );
});

it("warns when the test notification is rejected", () => {
  drive(
    model.effects.sendTest,
    { payload: { id: "receiver-1" } },
    { code: 500, message: "rejected" },
  );

  expect(message.success).not.toHaveBeenCalled();
  expect(message.warn).toHaveBeenCalledWith("rejected");
});

it("keeps unrelated alert state when a page loads", () => {
  const next = model.reducers.save(
    { alertList: [], total: 0, extra: "keep" },
    {
      payload: {
        dataList: [{ id: "receiver-1" }],
        page: { totalCount: 7 },
      },
    },
  );

  expect(next).toEqual({
    alertList: [{ id: "receiver-1" }],
    total: 7,
    extra: "keep",
  });
});
