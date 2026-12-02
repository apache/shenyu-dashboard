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

import React from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { fetchMatchingConditions } from "../../../services/api";
import {
  MatchingConditionCatalog,
  ConditionSourceSelect,
  ConditionOperatorSelect,
  ConditionTextValue,
  changeCondition,
} from "./MatchingConditionChoices";

jest.mock("../../../services/api", () => ({
  fetchMatchingConditions: jest.fn(),
}));
jest.mock("../../../utils/IntlUtils", () => ({ getIntlContent: (key) => key }));
jest.mock("../../../components/ui/Select", () => {
  const R = jest.requireActual("react");
  function Select({ value, children, onChange }) {
    return R.createElement(
      "select",
      { value, onChange: (e) => onChange(e.target.value) },
      children,
    );
  }
  Select.Option = "option";
  Select.OptGroup = "optgroup";
  return { __esModule: true, default: Select };
});

const method = {
  id: "req_method",
  valueType: "HTTP_METHOD",
  status: "SUPPORTED",
  runtimeRegistered: true,
  displayKey: "matching.condition.source.req_method.display",
  operatorIds: ["=", "isBlank"],
  examples: [{ operatorId: "=", paramValue: "GET" }],
};
const catalog = {
  code: 200,
  data: {
    version: "1",
    sources: [method],
    operators: [
      { id: "=", displayKey: "Equals" },
      { id: "isBlank", displayKey: "Is blank" },
    ],
  },
};
const sourceDictionary = [
  { dictValue: "req_method", dictName: "Legacy method" },
];
const operators = [
  { dictValue: "=", dictName: "Legacy equals" },
  { dictValue: "isBlank", dictName: "Legacy is blank" },
];

function Editor({
  namespaceId,
  value = "req_method",
  operator = "=",
  onChange = jest.fn(),
}) {
  return (
    <MatchingConditionCatalog namespaceId={namespaceId}>
      <ConditionSourceSelect
        dictionary={sourceDictionary}
        condition={{
          paramType: value,
          operator,
          paramValue: "CUSTOM",
          paramName: "/",
        }}
        onChange={onChange}
      />
      <ConditionOperatorSelect
        dictionary={operators}
        source={value}
        value={operator}
        onChange={onChange}
      />
      <ConditionTextValue
        condition={{ paramType: value, operator, paramValue: "CUSTOM" }}
        onChange={onChange}
      />
    </MatchingConditionCatalog>
  );
}

it("uses the applicable operators from v1, suggests methods, and retains custom comparison values", async () => {
  fetchMatchingConditions.mockResolvedValue(catalog);
  const onChange = jest.fn();
  render(<Editor onChange={onChange} />);
  await screen.findByRole("option", { name: "Is blank" });
  const input = screen.getByDisplayValue("CUSTOM");
  expect(input.placeholder).toBe("GET");
  expect([...input.list.options].map((o) => o.value)).toContain("PATCH");
  fireEvent.change(input, { target: { value: "PROPFIND" } });
  expect(onChange).toHaveBeenCalledWith("PROPFIND");
});

it("keeps client host in advanced choices and request domain and client IP in common choices", async () => {
  const sources = ["host", "domain", "ip"].map((id) => ({
    ...method,
    id,
    displayKey: id,
  }));
  fetchMatchingConditions.mockResolvedValue({
    ...catalog,
    data: { ...catalog.data, sources },
  });
  render(<Editor value="host" />);
  const advanced = await screen.findByRole("group", {
    name: "SHENYU.CONDITION.ADVANCED",
  });
  expect(within(advanced).getByRole("option", { name: "host" }).selected).toBe(
    true,
  );
  for (const name of ["domain", "ip"]) {
    expect(screen.getByRole("option", { name }).closest("optgroup")).toBeNull();
  }
});

it("keeps stored custom sources and operators even when neither dictionary contains them", async () => {
  fetchMatchingConditions.mockResolvedValue(catalog);
  render(<Editor value="custom-source" operator="custom-op" />);
  const group = await screen.findByRole("group", {
    name: "SHENYU.CONDITION.ADVANCED",
  });
  expect(within(group).getByRole("option").selected).toBe(true);
  expect(screen.getByRole("option", { name: "custom-op" }).selected).toBe(true);
});

it.each([
  () => Promise.reject(new Error("404")),
  () =>
    Promise.resolve({ ...catalog, data: { ...catalog.data, version: "2" } }),
  () =>
    Promise.resolve({ ...catalog, data: { ...catalog.data, sources: [null] } }),
])(
  "keeps the legacy dictionary on a failed or incompatible response",
  async (load) => {
    fetchMatchingConditions.mockImplementation(load);
    await act(async () => {
      render(<Editor />);
    });
    expect(screen.getByRole("option", { name: "Legacy equals" })).toBeTruthy();
    expect(
      screen.queryByRole("option", { name: "Legacy is blank" }),
    ).toBeNull();
    expect(screen.getByDisplayValue("CUSTOM").list).toBeNull();
  },
);

it("ignores a catalog response that comes back after switching namespaces", async () => {
  let returnFirst;
  let returnSecond;
  fetchMatchingConditions.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        returnFirst = resolve;
      }),
  );
  fetchMatchingConditions.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        returnSecond = resolve;
      }),
  );
  const { rerender } = render(<Editor namespaceId="one" />);
  rerender(<Editor namespaceId="two" />);
  await act(async () => returnSecond(catalog));
  await act(async () => returnFirst({ code: 404 }));
  expect(screen.getByRole("option", { name: "Is blank" })).toBeTruthy();
  expect(screen.getByDisplayValue("CUSTOM").value).toBe("CUSTOM");
});

it("preserves the operator when supported and asks for another when incompatible", () => {
  const previous = Object.freeze({
    paramType: "header",
    paramName: "X-Tenant",
    operator: "=",
    paramValue: "north",
    id: "row-1",
  });
  expect(changeCondition(previous, "paramType", "req_method", method)).toEqual({
    ...previous,
    paramType: "req_method",
    paramName: "/",
  });
  expect(
    changeCondition(previous, "paramType", "cookie", {
      operatorIds: ["isBlank"],
    }),
  ).toEqual({ ...previous, paramType: "cookie", operator: "" });
});

it("keeps the existing row until the operator confirms a source change that replaces a name or operator", async () => {
  fetchMatchingConditions.mockResolvedValue(catalog);
  const onChange = jest.fn();
  render(
    <MatchingConditionCatalog>
      <ConditionSourceSelect
        dictionary={sourceDictionary}
        condition={{
          paramType: "header",
          paramName: "X-Team",
          operator: "regex",
          paramValue: "red|blue",
        }}
        onChange={onChange}
      />
    </MatchingConditionCatalog>,
  );
  await screen.findByRole("option", {
    name: "matching.condition.source.req_method.display",
  });
  const select = screen.getByRole("combobox");
  fireEvent.change(select, { target: { value: "req_method" } });
  expect(onChange).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "SHENYU.COMMON.CALCEL" }));
  expect(onChange).not.toHaveBeenCalled();
  fireEvent.change(select, { target: { value: "req_method" } });
  fireEvent.click(
    screen.getByRole("button", { name: "SHENYU.CONDITION.APPLY_SOURCE" }),
  );
  expect(onChange).toHaveBeenCalledWith("req_method", method);
});

it("uses the descriptor name contract when selecting an advanced source, while keeping a custom gateway field editable", () => {
  const condition = {
    paramType: "header",
    operator: "=",
    paramName: "",
    paramValue: "kept",
  };
  const descriptor = {
    id: "path",
    paramNameRequired: false,
    runtimeRegistered: false,
    operatorIds: ["="],
  };
  expect(
    changeCondition(condition, "paramType", "path", descriptor).paramName,
  ).toBe("/");
  expect(
    changeCondition(
      { ...condition, paramName: "custom-key" },
      "paramType",
      "path",
      descriptor,
    ).paramName,
  ).toBe("custom-key");
});
