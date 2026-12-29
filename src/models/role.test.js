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
  addRole,
  deleteRole,
  findRole,
  getAllRoles,
  getRoleList,
  updateRole,
} from "../services/api";
import model from "./role";

jest.mock("../components/ui/feedback", () => ({
  message: {
    success: jest.fn(),
    warn: jest.fn(),
  },
}));
jest.mock("../services/api", () => ({
  addRole: jest.fn(),
  deleteRole: jest.fn(),
  findRole: jest.fn(),
  getAllRoles: jest.fn(),
  getRoleList: jest.fn(),
  updateRole: jest.fn(),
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

it("maps role rows with stable keys and the reported total", () => {
  const { call, put } = drive(
    model.effects.fetch,
    { payload: { roleName: "admin", currentPage: 2, pageSize: 10 } },
    {
      code: 200,
      data: {
        page: { totalCount: 2 },
        dataList: [{ id: "role-1" }, { id: "role-2" }],
      },
    },
  );

  expect(call).toHaveBeenCalledWith(getRoleList, {
    roleName: "admin",
    currentPage: 2,
    pageSize: 10,
  });
  expect(put).toHaveBeenCalledWith({
    type: "saveRoles",
    payload: {
      total: 2,
      dataList: [
        { id: "role-1", key: "role-1" },
        { id: "role-2", key: "role-2" },
      ],
    },
  });
});

it("keeps the displayed roles when the list request is rejected", () => {
  const { put } = drive(
    model.effects.fetch,
    { payload: { currentPage: 1, pageSize: 10 } },
    { code: 500, message: "unavailable" },
  );

  expect(put).not.toHaveBeenCalled();
});

it("replaces all roles only after a successful load", () => {
  const success = drive(
    model.effects.fetchAll,
    {},
    { code: 200, data: [{ id: "role-1", roleName: "admin" }] },
  );

  expect(success.call).toHaveBeenCalledWith(getAllRoles);
  expect(success.put).toHaveBeenCalledWith({
    type: "saveAllRoles",
    payload: { allRoles: [{ id: "role-1", roleName: "admin" }] },
  });

  const rejected = drive(
    model.effects.fetchAll,
    {},
    { code: 500, message: "unavailable" },
  );
  expect(rejected.put).not.toHaveBeenCalled();
});

it("hands the requested role to the editor", () => {
  const callback = jest.fn();
  const { call } = drive(
    model.effects.fetchItem,
    { payload: { id: "role-1" }, callback },
    { code: 200, data: { id: "role-1", roleName: "admin" } },
  );

  expect(call).toHaveBeenCalledWith(findRole, { id: "role-1" });
  expect(callback).toHaveBeenCalledWith({
    id: "role-1",
    roleName: "admin",
  });
  expect(message.warn).not.toHaveBeenCalled();
});

it("reports a missing role instead of opening an empty editor", () => {
  const callback = jest.fn();
  drive(
    model.effects.fetchItem,
    { payload: { id: "missing" }, callback },
    { code: 404, message: "not found" },
  );

  expect(callback).not.toHaveBeenCalled();
  expect(message.warn).toHaveBeenCalledWith("not found");
});

it.each([
  ["add", model.effects.add, addRole],
  ["update", model.effects.update, updateRole],
])(
  "confirms a successful %s and reloads the current page",
  (name, effect, api) => {
    const callback = jest.fn();
    const fetchValue = { roleName: "admin", currentPage: 3, pageSize: 20 };
    const { call, put } = drive(
      effect,
      { payload: { id: "role-1" }, callback, fetchValue },
      { code: 200, data: null },
    );

    expect(call).toHaveBeenCalledWith(api, { id: "role-1" });
    expect(message.success).toHaveBeenCalledWith(
      `SHENYU.COMMON.RESPONSE.${name.toUpperCase()}.SUCCESS`,
    );
    expect(callback).toHaveBeenCalledTimes(1);
    expect(put).toHaveBeenCalledWith({ type: "reload", fetchValue });
  },
);

it.each([
  ["add", model.effects.add, addRole],
  ["update", model.effects.update, updateRole],
  ["delete", model.effects.delete, deleteRole],
])(
  "keeps the editor open and does not reload after a rejected %s",
  (name, effect, api) => {
    const callback = jest.fn();
    const fetchValue = { roleName: "admin", currentPage: 1, pageSize: 12 };
    const { call, put } = drive(
      effect,
      { payload: { list: ["role-1"] }, callback, fetchValue },
      { code: 500, message: "rejected" },
    );

    expect(call).toHaveBeenCalledWith(api, expect.anything());
    expect(message.warn).toHaveBeenCalledWith("rejected");
    expect(message.success).not.toHaveBeenCalled();
    expect(callback).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
  },
);

it("sends only the selected role ids when deleting", () => {
  const { call } = drive(
    model.effects.delete,
    {
      payload: { list: ["role-1", "role-2"] },
      callback: jest.fn(),
      fetchValue: { currentPage: 1, pageSize: 12 },
    },
    { code: 200, data: null },
  );

  expect(call).toHaveBeenCalledWith(deleteRole, {
    list: ["role-1", "role-2"],
  });
});

it("reloads the list and the role choices with the current filters", () => {
  const fetchValue = {
    roleName: "admin",
    currentPage: 2,
    pageSize: 20,
    unrelated: "drop",
  };
  const put = jest.fn();
  const iterator = model.effects.reload({ fetchValue }, { put });

  iterator.next();
  iterator.next();
  expect(iterator.next().done).toBe(true);
  expect(put).toHaveBeenCalledTimes(2);
  expect(put).toHaveBeenNthCalledWith(1, {
    type: "fetch",
    payload: { roleName: "admin", currentPage: 2, pageSize: 20 },
  });
  expect(put).toHaveBeenNthCalledWith(2, { type: "fetchAll" });
});

it("keeps unrelated role state when a page loads", () => {
  const next = model.reducers.saveRoles(
    { allRoles: [{ id: "all-1" }], roleList: [], total: 0 },
    {
      payload: {
        total: 1,
        dataList: [{ id: "role-1", key: "role-1" }],
      },
    },
  );

  expect(next).toEqual({
    allRoles: [{ id: "all-1" }],
    roleList: [{ id: "role-1", key: "role-1" }],
    total: 1,
  });
});
