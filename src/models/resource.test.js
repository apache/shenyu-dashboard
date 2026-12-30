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
import { message } from "../components/ui/feedback";
import {
  addResource,
  deleteResource,
  findResource,
  getAllResources,
  getButtons,
  getMenuTree,
  updateResource,
} from "../services/api";
import model from "./resource";

jest.mock("../components/ui/feedback", () => ({
  message: {
    success: jest.fn(),
    warn: jest.fn(),
  },
}));
jest.mock("../services/api", () => ({
  addResource: jest.fn(),
  deleteResource: jest.fn(),
  findResource: jest.fn(),
  getAllResources: jest.fn(),
  getButtons: jest.fn(),
  getMenuTree: jest.fn(),
  updateResource: jest.fn(),
}));
jest.mock("../utils/IntlUtils", () => ({
  getIntlContent: (key) => key,
}));

beforeEach(() => window.sessionStorage.clear());
afterEach(() => window.sessionStorage.clear());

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

it("does not let a previous session overwrite the new session menu tree", async () => {
  let complete;
  getMenuTree.mockReturnValue(
    new Promise((resolve) => {
      complete = resolve;
    }),
  );
  window.sessionStorage.setItem("token", "expired-session");
  const dispatch = jest.fn();
  const pending = runSaga(
    { dispatch },
    model.effects.fetchMenuTree,
    {},
    effects,
  ).done;
  window.sessionStorage.setItem("token", "new-session");
  complete({ code: 200, data: [{ id: "expired-menu" }] });
  await pending;
  expect(dispatch).not.toHaveBeenCalled();
});

it("still saves the current session menu tree", async () => {
  getMenuTree.mockResolvedValue({ code: 200, data: [{ id: "current-menu" }] });
  const dispatch = jest.fn();
  await runSaga({ dispatch }, model.effects.fetchMenuTree, {}, effects).done;
  expect(dispatch).toHaveBeenCalledWith({
    type: "saveMenuTree",
    payload: { menuTree: [{ id: "current-menu" }] },
  });
});

it("clears resource and authorized-menu data between logins", () => {
  const state = {
    resourceList: [{ id: "old" }],
    menuTree: [{ id: "old" }],
    authMenu: [{ path: "/old" }],
    total: 1,
  };
  expect(model.reducers.resetSession(state)).toEqual(model.state);
  expect(state.total).toBe(1);
});

it("maps resource rows with stable keys and the reported total", () => {
  const payload = { currentPage: 1, pageSize: 12 };
  const { call, put } = drive(
    model.effects.fetch,
    { payload },
    {
      code: 200,
      data: {
        page: { totalCount: 2 },
        dataList: [{ id: "r-1" }, { id: "r-2" }],
      },
    },
  );

  expect(call).toHaveBeenCalledWith(getAllResources, payload);
  expect(put).toHaveBeenCalledWith({
    type: "saveResources",
    payload: {
      total: 2,
      dataList: [
        { id: "r-1", key: "r-1" },
        { id: "r-2", key: "r-2" },
      ],
    },
  });
});

it("keeps the listed resources when loading them fails", () => {
  const { put } = drive(
    model.effects.fetch,
    { payload: { currentPage: 1, pageSize: 12 } },
    { code: 500, data: null, message: "unavailable" },
  );

  expect(put).not.toHaveBeenCalled();
});

it("hands the requested resource to its editor", () => {
  const callback = jest.fn();
  const { call } = drive(
    model.effects.fetchItem,
    { payload: { id: "r-1" }, callback },
    { code: 200, data: { id: "r-1", name: "system:user" } },
  );

  expect(call).toHaveBeenCalledWith(findResource, { id: "r-1" });
  expect(callback).toHaveBeenCalledWith({ id: "r-1", name: "system:user" });
});

it("warns when the requested resource cannot be loaded", () => {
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
  {
    action: "add",
    effect: model.effects.add,
    api: addResource,
    key: "ADD",
    payload: { id: "r-1" },
  },
  {
    action: "update",
    effect: model.effects.update,
    api: updateResource,
    key: "UPDATE",
    payload: { id: "r-1" },
  },
  {
    action: "delete",
    effect: model.effects.delete,
    api: deleteResource,
    key: "DELETE",
    payload: { list: ["r-1"] },
  },
])(
  "confirms a successful resource $action",
  ({ effect, api, key, payload }) => {
    const callback = jest.fn();
    const { call } = drive(effect, { payload, callback }, { code: 200 });

    expect(call).toHaveBeenCalledWith(api, payload);
    expect(message.success).toHaveBeenCalledWith(
      `SHENYU.COMMON.RESPONSE.${key}.SUCCESS`,
    );
    expect(callback).toHaveBeenCalledTimes(1);
  },
);

it.each([
  { action: "add", effect: model.effects.add, api: addResource },
  { action: "update", effect: model.effects.update, api: updateResource },
  { action: "delete", effect: model.effects.delete, api: deleteResource },
])(
  "keeps the resource editor open after a rejected $action",
  ({ effect, api }) => {
    const callback = jest.fn();
    const payload = { list: ["r-1"], id: "r-1" };
    const { call, put } = drive(
      effect,
      { payload, callback },
      { code: 500, message: "rejected" },
    );

    expect(call).toHaveBeenCalledWith(api, expect.anything());
    expect(message.warn).toHaveBeenCalledWith("rejected");
    expect(message.success).not.toHaveBeenCalled();
    expect(callback).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
  },
);

it("deletes only the selected resource ids", () => {
  const { call } = drive(
    model.effects.delete,
    { payload: { list: ["r-1", "r-2"], name: "ignored" }, callback: jest.fn() },
    { code: 200 },
  );

  expect(call).toHaveBeenCalledWith(deleteResource, { list: ["r-1", "r-2"] });
});

it("hands the button list to the caller", () => {
  const callback = jest.fn();
  const { call } = drive(
    model.effects.fetchButtons,
    { payload: { id: "r-1" }, callback },
    { code: 200, data: [{ id: "b-1" }] },
  );

  expect(call).toHaveBeenCalledWith(getButtons, { id: "r-1" });
  expect(callback).toHaveBeenCalledWith([{ id: "b-1" }]);
});

it("warns when the button list cannot be loaded", () => {
  const callback = jest.fn();
  drive(
    model.effects.fetchButtons,
    { payload: { id: "r-1" }, callback },
    { code: 500, message: "unavailable" },
  );

  expect(callback).not.toHaveBeenCalled();
  expect(message.warn).toHaveBeenCalledWith("unavailable");
});

it("saves the authorized menu tree", () => {
  const authMenu = [{ path: "/system" }];
  const put = jest.fn();
  const iterator = model.effects.authorizedMenuTree(
    { payload: { authMenu } },
    { put },
  );

  iterator.next();
  expect(iterator.next().done).toBe(true);
  expect(put).toHaveBeenCalledTimes(1);
  expect(put).toHaveBeenCalledWith({
    type: "saveAuthMenu",
    payload: { authMenu },
  });
});

it("keeps unrelated state when resources, menu tree, or auth menu load", () => {
  expect(
    model.reducers.saveResources(
      { resourceList: [], total: 0, extra: "keep" },
      { payload: { total: 3, dataList: [{ id: "r-1" }] } },
    ),
  ).toEqual({
    resourceList: [{ id: "r-1" }],
    total: 3,
    extra: "keep",
  });

  expect(
    model.reducers.saveMenuTree(
      { menuTree: [], extra: "keep" },
      { payload: { menuTree: [{ id: "menu-1" }] } },
    ),
  ).toEqual({ menuTree: [{ id: "menu-1" }], extra: "keep" });

  expect(
    model.reducers.saveAuthMenu(
      { authMenu: [], extra: "keep" },
      { payload: { authMenu: [{ path: "/system" }] } },
    ),
  ).toEqual({ authMenu: [{ path: "/system" }], extra: "keep" });
});
