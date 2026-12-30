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
  addScaleRule,
  deleteScaleRules,
  getAllScalePolicies,
  getScalePolicy,
  getScaleRule,
  getScaleRules,
  updateScalePolicy,
  updateScaleRule,
} from "../services/api";
import model from "./scale";

jest.mock("../components/ui/feedback", () => ({
  message: {
    success: jest.fn(),
    warn: jest.fn(),
  },
}));
jest.mock("../services/api", () => ({
  addScaleRule: jest.fn(),
  deleteScaleRules: jest.fn(),
  getAllScalePolicies: jest.fn(),
  getScalePolicy: jest.fn(),
  getScaleRule: jest.fn(),
  getScaleRules: jest.fn(),
  updateScalePolicy: jest.fn(),
  updateScaleRule: jest.fn(),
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

it("saves scaling policies sorted by their sort value", () => {
  const policies = [{ sort: 2 }, { sort: 0 }, { sort: 1 }];
  const { call, put } = drive(
    model.effects.fetchPolicy,
    {},
    { code: 200, data: policies },
  );

  expect(call).toHaveBeenCalledWith(getAllScalePolicies);
  expect(put).toHaveBeenCalledWith({
    type: "savePolicy",
    payload: [{ sort: 0 }, { sort: 1 }, { sort: 2 }],
  });
});

it("keeps the listed policies when loading them fails", () => {
  const { put } = drive(
    model.effects.fetchPolicy,
    {},
    { code: 500, data: null, message: "unavailable" },
  );

  expect(put).not.toHaveBeenCalled();
});

it("keeps the listed rules when loading them fails", () => {
  const { call, put } = drive(
    model.effects.fetchRule,
    { payload: { policyId: "p-1" } },
    { code: 500, data: null, message: "unavailable" },
  );

  expect(call).toHaveBeenCalledWith(getScaleRules, { policyId: "p-1" });
  expect(put).not.toHaveBeenCalled();
});

it("saves the scaling rule page returned by Admin", () => {
  const data = {
    dataList: [{ id: "rule-1" }],
    page: { totalCount: 1 },
  };
  const { put } = drive(
    model.effects.fetchRule,
    { payload: { policyId: "p-1" } },
    { code: 200, data },
  );

  expect(put).toHaveBeenCalledWith({ type: "saveRule", payload: data });
});

it("hands a scaling policy to its editor", () => {
  const callback = jest.fn();
  const { call } = drive(
    model.effects.fetchPolicyItem,
    { payload: { id: "policy-1" }, callback },
    { code: 200, data: { id: "policy-1" } },
  );

  expect(call).toHaveBeenCalledWith(getScalePolicy, { id: "policy-1" });
  expect(callback).toHaveBeenCalledWith({ id: "policy-1" });
});

it("does not open the policy editor for a failed lookup", () => {
  const callback = jest.fn();
  drive(
    model.effects.fetchPolicyItem,
    { payload: { id: "missing" }, callback },
    { code: 404, message: "not found" },
  );

  expect(callback).not.toHaveBeenCalled();
});

it("hands a scaling rule to its editor", () => {
  const callback = jest.fn();
  const { call } = drive(
    model.effects.fetchRuleItem,
    { payload: { id: "rule-1" }, callback },
    { code: 200, data: { id: "rule-1" } },
  );

  expect(call).toHaveBeenCalledWith(getScaleRule, { id: "rule-1" });
  expect(callback).toHaveBeenCalledWith({ id: "rule-1" });
});

it("does not open the rule editor for a failed lookup", () => {
  const callback = jest.fn();
  drive(
    model.effects.fetchRuleItem,
    { payload: { id: "missing" }, callback },
    { code: 404, message: "not found" },
  );

  expect(callback).not.toHaveBeenCalled();
});

it.each([
  {
    action: "update",
    target: "policy",
    effect: model.effects.updatePolicy,
    api: updateScalePolicy,
    key: "UPDATE",
  },
  {
    action: "add",
    target: "rule",
    effect: model.effects.addRule,
    api: addScaleRule,
    key: "ADD",
  },
  {
    action: "update",
    target: "rule",
    effect: model.effects.updateRule,
    api: updateScaleRule,
    key: "UPDATE",
  },
])("confirms a successful $target $action", ({ effect, api, key }) => {
  const callback = jest.fn();
  const payload = { id: "row-1" };
  const { call } = drive(effect, { payload, callback }, { code: 200 });

  expect(call).toHaveBeenCalledWith(api, payload);
  expect(message.success).toHaveBeenCalledWith(
    `SHENYU.COMMON.RESPONSE.${key}.SUCCESS`,
  );
  expect(callback).toHaveBeenCalledTimes(1);
});

it.each([
  {
    action: "update",
    target: "policy",
    effect: model.effects.updatePolicy,
  },
  {
    action: "add",
    target: "rule",
    effect: model.effects.addRule,
  },
  {
    action: "update",
    target: "rule",
    effect: model.effects.updateRule,
  },
])("keeps the $target editor open after a rejected $action", ({ effect }) => {
  const callback = jest.fn();
  drive(
    effect,
    { payload: { id: "row-1" }, callback },
    { code: 500, message: "rejected" },
  );

  expect(callback).not.toHaveBeenCalled();
  expect(message.warn).toHaveBeenCalledWith("rejected");
  expect(message.success).not.toHaveBeenCalled();
});

it("deletes the selected rules and reloads the page", () => {
  const callback = jest.fn();
  const fetchValue = { policyId: "p-1", currentPage: 2, pageSize: 12 };
  const { call, put } = drive(
    model.effects.deleteRules,
    {
      payload: { list: ["rule-1", "rule-2"] },
      callback,
      fetchValue,
    },
    { code: 200 },
  );

  expect(call).toHaveBeenCalledWith(deleteScaleRules, {
    list: ["rule-1", "rule-2"],
  });
  expect(callback).toHaveBeenCalledTimes(1);
  expect(put).toHaveBeenCalledWith({ type: "reload", fetchValue });
});

it("keeps the rules after a rejected delete", () => {
  const callback = jest.fn();
  const { call, put } = drive(
    model.effects.deleteRules,
    {
      payload: { list: ["rule-1"] },
      callback,
      fetchValue: { policyId: "p-1", currentPage: 1, pageSize: 12 },
    },
    { code: 500, message: "rejected" },
  );

  expect(call).toHaveBeenCalledWith(deleteScaleRules, { list: ["rule-1"] });
  expect(message.warn).toHaveBeenCalledWith("rejected");
  expect(callback).not.toHaveBeenCalled();
  expect(put).not.toHaveBeenCalled();
});

it("reloads rules with the supplied filters", () => {
  const fetchValue = { policyId: "p-1", currentPage: 2, pageSize: 12 };
  const put = jest.fn();
  const iterator = model.effects.reload({ fetchValue }, { put });

  iterator.next();
  expect(iterator.next().done).toBe(true);
  expect(put).toHaveBeenCalledTimes(1);
  expect(put).toHaveBeenCalledWith({
    type: "fetchRule",
    payload: { policyId: "p-1", currentPage: 2, pageSize: 12 },
  });
});

it("reloads rules with an empty payload when filters are missing", () => {
  const put = jest.fn();
  const iterator = model.effects.reload({}, { put });

  iterator.next();
  expect(iterator.next().done).toBe(true);
  expect(put).toHaveBeenCalledTimes(1);
  expect(put).toHaveBeenCalledWith({ type: "fetchRule", payload: {} });
});

it("keeps unrelated state when policy and rule pages load", () => {
  const rules = model.reducers.saveRule(
    { policyList: [{ id: "policy-1" }], total: 0, extra: "keep" },
    {
      payload: {
        dataList: [{ id: "rule-1" }],
        page: { totalCount: 3 },
      },
    },
  );
  expect(rules).toEqual({
    policyList: [{ id: "policy-1" }],
    ruleList: [{ id: "rule-1" }],
    total: 3,
    extra: "keep",
  });

  expect(
    model.reducers.savePolicy(
      { ruleList: [], extra: "keep" },
      { payload: [{ sort: 0 }] },
    ),
  ).toEqual({ ruleList: [], policyList: [{ sort: 0 }], extra: "keep" });
});
