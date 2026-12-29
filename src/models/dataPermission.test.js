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
  addDataPermisionRule,
  addDataPermisionSelector,
  deleteDataPermisionRule,
  deleteDataPermisionSelector,
  getDataPermisionRules,
  getDataPermisionSelectors,
} from "../services/api";
import model from "./dataPermission";

jest.mock("../components/ui/feedback", () => ({
  message: {
    success: jest.fn(),
    warn: jest.fn(),
  },
}));
jest.mock("../services/api", () => ({
  addDataPermisionRule: jest.fn(),
  addDataPermisionSelector: jest.fn(),
  deleteDataPermisionRule: jest.fn(),
  deleteDataPermisionSelector: jest.fn(),
  getDataPermisionRules: jest.fn(),
  getDataPermisionSelectors: jest.fn(),
}));

function drive(effect, params, response) {
  const call = jest.fn(() => response);
  const iterator = effect(params, { call });
  let step = iterator.next();
  while (!step.done) {
    step = iterator.next(step.value);
  }
  return { call };
}

it.each([
  {
    label: "selectors",
    effect: model.effects.fetchDataPermisionSelectors,
    api: getDataPermisionSelectors,
  },
  {
    label: "rules",
    effect: model.effects.fetchDataPermisionRules,
    api: getDataPermisionRules,
  },
])(
  "maps $label to stable row keys and the reported total",
  ({ effect, api }) => {
    const callback = jest.fn();
    const payload = { userId: "u-1", currentPage: 2, pageSize: 10 };
    const { call } = drive(
      effect,
      { payload, callback },
      {
        code: 200,
        data: {
          page: { totalCount: 2 },
          dataList: [{ id: "row-1" }, { id: "row-2" }],
        },
      },
    );

    expect(call).toHaveBeenCalledWith(api, payload);
    expect(callback).toHaveBeenCalledWith({
      total: 2,
      dataList: [
        { id: "row-1", key: "row-1" },
        { id: "row-2", key: "row-2" },
      ],
    });
  },
);

it.each([
  { label: "selectors", effect: model.effects.fetchDataPermisionSelectors },
  { label: "rules", effect: model.effects.fetchDataPermisionRules },
])("clears stale $label when the page request fails", ({ effect }) => {
  const callback = jest.fn();
  drive(
    effect,
    { payload: { userId: "u-1" }, callback },
    { code: 500, message: "unavailable" },
  );

  expect(callback).toHaveBeenCalledWith({ total: 0, dataList: [] });
});

it.each([
  {
    action: "add",
    target: "selector",
    effect: model.effects.addPermisionSelector,
    api: addDataPermisionSelector,
  },
  {
    action: "delete",
    target: "selector",
    effect: model.effects.deletePermisionSelector,
    api: deleteDataPermisionSelector,
  },
  {
    action: "add",
    target: "rule",
    effect: model.effects.addPermisionRule,
    api: addDataPermisionRule,
  },
  {
    action: "delete",
    target: "rule",
    effect: model.effects.deletePermisionRule,
    api: deleteDataPermisionRule,
  },
])(
  "closes the $target dialog after a successful $action",
  ({ effect, api }) => {
    const callback = jest.fn();
    const payload = { userId: "u-1", resourceId: "r-1" };
    const { call } = drive(effect, { payload, callback }, { code: 200 });

    expect(call).toHaveBeenCalledWith(api, payload);
    expect(callback).toHaveBeenCalledTimes(1);
    expect(message.warn).not.toHaveBeenCalled();
  },
);

it.each([
  {
    action: "add",
    target: "selector",
    effect: model.effects.addPermisionSelector,
  },
  {
    action: "delete",
    target: "selector",
    effect: model.effects.deletePermisionSelector,
  },
  {
    action: "add",
    target: "rule",
    effect: model.effects.addPermisionRule,
  },
  {
    action: "delete",
    target: "rule",
    effect: model.effects.deletePermisionRule,
  },
])("keeps the $target dialog open after a rejected $action", ({ effect }) => {
  const callback = jest.fn();
  drive(
    effect,
    { payload: { userId: "u-1", resourceId: "r-1" }, callback },
    { code: 500, message: "rejected" },
  );

  expect(callback).not.toHaveBeenCalled();
  expect(message.warn).toHaveBeenCalledWith("rejected");
  expect(message.success).not.toHaveBeenCalled();
});
