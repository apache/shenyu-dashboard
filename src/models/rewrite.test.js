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
  addRule,
  addSelector,
  deleteRule,
  deleteSelector,
  findRule,
  findSelector,
  getAllRules,
  getAllSelectors,
  updateRule,
  updateSelector,
} from "../services/api";
import model from "./rewrite";

jest.mock("../components/ui/feedback", () => ({
  message: {
    success: jest.fn(),
    warn: jest.fn(),
  },
}));
jest.mock("../services/api", () => ({
  addRule: jest.fn(),
  addSelector: jest.fn(),
  deleteRule: jest.fn(),
  deleteSelector: jest.fn(),
  findRule: jest.fn(),
  findSelector: jest.fn(),
  getAllRules: jest.fn(),
  getAllSelectors: jest.fn(),
  updateRule: jest.fn(),
  updateSelector: jest.fn(),
}));
jest.mock("../utils/IntlUtils", () => ({
  getIntlContent: (key) => key,
}));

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

const selectorsPage = {
  selectorTotal: 2,
  selectorList: [
    { id: "s-1", key: "s-1" },
    { id: "s-2", key: "s-2" },
  ],
};

it("saves the selector page and loads the first selector's rules", () => {
  const { call, put } = drive(
    model.effects.fetchSelector,
    { payload: { pluginId: "divide", currentPage: 1 } },
    {
      code: 200,
      data: {
        page: { totalCount: 2 },
        dataList: [{ id: "s-1" }, { id: "s-2" }],
      },
    },
  );

  expect(call).toHaveBeenCalledWith(getAllSelectors, {
    pluginId: "divide",
    currentPage: 1,
  });
  expect(put).toHaveBeenNthCalledWith(1, {
    type: "saveSelector",
    payload: selectorsPage,
  });
  expect(put).toHaveBeenNthCalledWith(2, {
    type: "saveCurrentSelector",
    payload: { currentSelector: { id: "s-1", key: "s-1" } },
  });
  expect(put).toHaveBeenNthCalledWith(3, {
    type: "fetchRule",
    payload: { currentPage: 1, pageSize: 12, selectorId: "s-1" },
  });
});

it("clears the current selector and skips rule loading for an empty page", () => {
  const { put } = drive(
    model.effects.fetchSelector,
    { payload: { pluginId: "divide", currentPage: 1 } },
    { code: 200, data: { page: { totalCount: 0 }, dataList: [] } },
  );

  expect(put).toHaveBeenCalledWith({
    type: "saveCurrentSelector",
    payload: { currentSelector: "" },
  });
  expect(put).not.toHaveBeenCalledWith(
    expect.objectContaining({ type: "fetchRule" }),
  );
});

it("keeps the listed selectors when loading them fails", () => {
  const { put } = drive(
    model.effects.fetchSelector,
    { payload: { pluginId: "divide", currentPage: 1 } },
    { code: 500, data: null, message: "unavailable" },
  );

  expect(put).not.toHaveBeenCalled();
});

it("saves rule rows with stable keys and their total", () => {
  const { call, put } = drive(
    model.effects.fetchRule,
    { payload: { selectorId: "s-1", currentPage: 1 } },
    {
      code: 200,
      data: {
        page: { totalCount: 1 },
        dataList: [{ id: "r-1" }],
      },
    },
  );

  expect(call).toHaveBeenCalledWith(getAllRules, {
    selectorId: "s-1",
    currentPage: 1,
  });
  expect(put).toHaveBeenCalledWith({
    type: "saveRule",
    payload: { ruleTotal: 1, ruleList: [{ id: "r-1", key: "r-1" }] },
  });
});

it("keeps the listed rules when loading them fails", () => {
  const { put } = drive(
    model.effects.fetchRule,
    { payload: { selectorId: "s-1", currentPage: 1 } },
    { code: 500, data: null, message: "unavailable" },
  );

  expect(put).not.toHaveBeenCalled();
});

it.each([
  {
    action: "selector",
    effect: model.effects.addSelector,
    api: addSelector,
    reload: "reload",
    fetchValue: { pluginId: "divide", currentPage: 1 },
  },
  {
    action: "rule",
    effect: model.effects.addRule,
    api: addRule,
    reload: "reloadRule",
    fetchValue: { selectorId: "s-1", currentPage: 1 },
  },
])(
  "confirms a successful $action add and reloads the page",
  ({ effect, api, reload, fetchValue }) => {
    const callback = jest.fn();
    const payload = { name: "demo" };
    const { call, put } = drive(
      effect,
      { payload, callback, fetchValue },
      { code: 200 },
    );

    expect(call).toHaveBeenCalledWith(api, payload);
    expect(message.success).toHaveBeenCalledWith(
      "SHENYU.COMMON.RESPONSE.ADD.SUCCESS",
    );
    expect(callback).toHaveBeenCalledTimes(1);
    expect(put).toHaveBeenCalledWith({ type: reload, fetchValue });
  },
);

it.each([
  { action: "selector", effect: model.effects.addSelector, api: addSelector },
  { action: "rule", effect: model.effects.addRule, api: addRule },
])("keeps the $action editor open after a rejected add", ({ effect, api }) => {
  const callback = jest.fn();
  const payload = { name: "demo" };
  const { call, put } = drive(
    effect,
    { payload, callback, fetchValue: { currentPage: 1 } },
    { code: 500, message: "rejected" },
  );

  expect(call).toHaveBeenCalledWith(api, payload);
  expect(message.warn).toHaveBeenCalledWith("rejected");
  expect(callback).not.toHaveBeenCalled();
  expect(put).not.toHaveBeenCalled();
});

it.each([
  {
    label: "selector",
    effect: model.effects.fetchSeItem,
    api: findSelector,
  },
  {
    label: "rule",
    effect: model.effects.fetchRuleItem,
    api: findRule,
  },
])("hands the requested $label to its editor", ({ effect, api }) => {
  const callback = jest.fn();
  const { call } = drive(
    effect,
    { payload: { id: "row-1" }, callback },
    { code: 200, data: { id: "row-1" } },
  );

  expect(call).toHaveBeenCalledWith(api, { id: "row-1" });
  expect(callback).toHaveBeenCalledWith({ id: "row-1" });
});

it.each([
  { label: "selector", effect: model.effects.fetchSeItem },
  { label: "rule", effect: model.effects.fetchRuleItem },
])("does not open the $label editor after a failed lookup", ({ effect }) => {
  const callback = jest.fn();
  drive(
    effect,
    { payload: { id: "missing" }, callback },
    { code: 404, message: "not found" },
  );

  expect(callback).not.toHaveBeenCalled();
});

it("clears the rule list before reloading after a selector delete", () => {
  const fetchValue = { pluginId: "divide", currentPage: 1 };
  const { call, put } = drive(
    model.effects.deleteSelector,
    { payload: { list: ["s-1", "s-2"] }, fetchValue },
    { code: 200 },
  );

  expect(call).toHaveBeenCalledWith(deleteSelector, {
    list: ["s-1", "s-2"],
  });
  expect(put).toHaveBeenNthCalledWith(1, {
    type: "saveRule",
    payload: { ruleTotal: 0, ruleList: [] },
  });
  expect(put).toHaveBeenNthCalledWith(2, { type: "reload", fetchValue });
});

it("keeps the selector list after a rejected selector delete", () => {
  const { call, put } = drive(
    model.effects.deleteSelector,
    {
      payload: { list: ["s-1"] },
      fetchValue: { pluginId: "divide", currentPage: 1 },
    },
    { code: 500, message: "rejected" },
  );

  expect(call).toHaveBeenCalledWith(deleteSelector, { list: ["s-1"] });
  expect(message.warn).toHaveBeenCalledWith("rejected");
  expect(put).not.toHaveBeenCalled();
});

it("confirms a successful selector update and reloads", () => {
  const callback = jest.fn();
  const fetchValue = { pluginId: "divide", currentPage: 1 };
  const { call, put } = drive(
    model.effects.updateSelector,
    { payload: { id: "s-1" }, callback, fetchValue },
    { code: 200 },
  );

  expect(call).toHaveBeenCalledWith(updateSelector, { id: "s-1" });
  expect(callback).toHaveBeenCalledTimes(1);
  expect(put).toHaveBeenCalledWith({ type: "reload", fetchValue });
  expect(message.success).toHaveBeenCalledWith(
    "SHENYU.COMMON.RESPONSE.UPDATE.SUCCESS",
  );
});

it("keeps the selector editor open after a rejected update", () => {
  const callback = jest.fn();
  const { put } = drive(
    model.effects.updateSelector,
    {
      payload: { id: "s-1" },
      callback,
      fetchValue: { pluginId: "divide", currentPage: 1 },
    },
    { code: 500, message: "rejected" },
  );

  expect(message.warn).toHaveBeenCalledWith("rejected");
  expect(callback).not.toHaveBeenCalled();
  expect(put).not.toHaveBeenCalled();
});

it("reloads the rule page after a successful rule delete", () => {
  const fetchValue = { selectorId: "s-1", currentPage: 2 };
  const { call, put } = drive(
    model.effects.deleteRule,
    { payload: { list: ["r-1"] }, fetchValue },
    { code: 200 },
  );

  expect(call).toHaveBeenCalledWith(deleteRule, { list: ["r-1"] });
  expect(put).toHaveBeenCalledWith({ type: "reloadRule", fetchValue });
});

it("keeps the rule list after a rejected rule delete", () => {
  const { call, put } = drive(
    model.effects.deleteRule,
    {
      payload: { list: ["r-1"] },
      fetchValue: { selectorId: "s-1", currentPage: 1 },
    },
    { code: 500, message: "rejected" },
  );

  expect(call).toHaveBeenCalledWith(deleteRule, { list: ["r-1"] });
  expect(message.warn).toHaveBeenCalledWith("rejected");
  expect(put).not.toHaveBeenCalled();
});

it("confirms a successful rule update and reloads", () => {
  const callback = jest.fn();
  const fetchValue = { selectorId: "s-1", currentPage: 2 };
  const { call, put } = drive(
    model.effects.updateRule,
    { payload: { id: "r-1" }, callback, fetchValue },
    { code: 200 },
  );

  expect(call).toHaveBeenCalledWith(updateRule, { id: "r-1" });
  expect(callback).toHaveBeenCalledTimes(1);
  expect(put).toHaveBeenCalledWith({ type: "reloadRule", fetchValue });
});

it("keeps the rule editor open after a rejected update", () => {
  const callback = jest.fn();
  const { put } = drive(
    model.effects.updateRule,
    {
      payload: { id: "r-1" },
      callback,
      fetchValue: { selectorId: "s-1", currentPage: 1 },
    },
    { code: 500, message: "rejected" },
  );

  expect(message.warn).toHaveBeenCalledWith("rejected");
  expect(callback).not.toHaveBeenCalled();
  expect(put).not.toHaveBeenCalled();
});

it("reloads selectors and rules with only the page filters", () => {
  const selectorPut = jest.fn();
  const selectorReload = model.effects.reload(
    {
      fetchValue: {
        pluginId: "divide",
        currentPage: 2,
        pageSize: 20,
        sort: "drop",
      },
    },
    { put: selectorPut },
  );
  selectorReload.next();
  expect(selectorReload.next().done).toBe(true);
  expect(selectorPut).toHaveBeenCalledTimes(1);
  expect(selectorPut).toHaveBeenCalledWith({
    type: "fetchSelector",
    payload: { pluginId: "divide", currentPage: 2, pageSize: 20 },
  });

  const rulePut = jest.fn();
  const ruleReload = model.effects.reloadRule(
    {
      fetchValue: {
        selectorId: "s-1",
        currentPage: 2,
        pageSize: 20,
        sort: "drop",
      },
    },
    { put: rulePut },
  );
  ruleReload.next();
  expect(ruleReload.next().done).toBe(true);
  expect(rulePut).toHaveBeenCalledTimes(1);
  expect(rulePut).toHaveBeenCalledWith({
    type: "fetchRule",
    payload: { selectorId: "s-1", currentPage: 2, pageSize: 20 },
  });
});

it("keeps unrelated state when selector and rule pages load", () => {
  expect(
    model.reducers.saveSelector(
      { ruleList: [], selectorTotal: 0, extra: "keep" },
      { payload: selectorsPage },
    ),
  ).toEqual({
    ruleList: [],
    selectorTotal: 2,
    selectorList: selectorsPage.selectorList,
    extra: "keep",
  });

  expect(
    model.reducers.saveRule(
      { selectorList: [], ruleTotal: 0, extra: "keep" },
      { payload: { ruleTotal: 3, ruleList: [{ id: "r-1" }] } },
    ),
  ).toEqual({
    selectorList: [],
    ruleTotal: 3,
    ruleList: [{ id: "r-1" }],
    extra: "keep",
  });

  expect(
    model.reducers.saveCurrentSelector(
      { selectorList: [] },
      { payload: { currentSelector: { id: "s-1" } } },
    ),
  ).toEqual({
    selectorList: [],
    currentSelector: { id: "s-1" },
  });
});
