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
import { act, fireEvent, render, screen } from "@testing-library/react";
import WrappedRule from "./Rule";
import { message } from "../../../components/ui/feedback";
import {
  buildConditionDrafts,
  toConditions,
} from "../../../utils/conditionDraft";
import { parseRequestSample } from "../../../utils/requestSample";

jest.mock("react-redux", () => ({ connect: () => (Component) => Component }));
jest.mock("./RuleCopy", () => () => null);
jest.mock("../../../services/api", () => ({
  fetchMatchingConditions: jest.fn(() => Promise.resolve(null)),
}));
jest.mock("../../../utils/IntlUtils", () => {
  const en = jest.requireActual("../../../locales/en-US.json");
  return {
    getIntlContent: (key) => (key.startsWith("SHENYU.IMPORT.") ? en[key] : key),
  };
});
jest.mock("../../../components/ui/feedback", () => ({
  message: { destroy: jest.fn(), error: jest.fn() },
}));

const Rule = WrappedRule.WrappedComponent;

function createRule(ruleConditions) {
  const handleOk = jest.fn();
  const values = {
    name: "Imported rule",
    matchMode: 0,
    logged: false,
    enabled: true,
    matchRestful: false,
    sort: "0",
    handleType: "2",
    handleJSON: "{}",
  };
  const component = new Rule({
    pluginName: "divide",
    ruleConditions,
    handleOk,
    form: {
      validateFieldsAndScroll: (callback) => callback(null, values),
    },
  });
  component.setState = (update) => {
    const next =
      typeof update === "function" ? update(component.state) : update;
    component.state = { ...component.state, ...next };
  };
  component.setState({ pluginHandleList: [] });
  return { component, handleOk };
}

function sampleConditions() {
  const drafts = buildConditionDrafts(
    parseRequestSample("curl 'https://api.example.com/orders/*?id=1&id=2'"),
  );
  return toConditions(drafts, ["path", "method", "query:0"]);
}

function renderImportRule(ruleConditions) {
  const handleOk = jest.fn();
  render(
    <WrappedRule
      pluginName="divide"
      name="Imported rule"
      matchMode="0"
      sort="1"
      handle="{}"
      ruleConditions={ruleConditions}
      handleOk={handleOk}
      dispatch={({ type, payload }) => {
        if (type === "pluginHandle/fetchByPluginId") {
          payload.callBack([], true);
        } else if (
          type === "shenyuDict/fetchByType" &&
          payload.type === "operator"
        ) {
          payload.callBack([
            { dictValue: "=", dictName: "Equals" },
            { dictValue: "isBlank", dictName: "Is blank" },
          ]);
        }
      }}
    />,
  );
  return handleOk;
}

function parseSample(text) {
  fireEvent.click(
    screen.getByRole("button", { name: "SHENYU.RULE.IMPORT_REQUEST" }),
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: { value: text },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
}

function applySample(text, fieldToToggle) {
  parseSample(text);
  fireEvent.click(screen.getByText(fieldToToggle));
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
}

it("discards a cancelled path template and saves the reviewed directory only once", async () => {
  const existing = {
    paramType: "header",
    paramName: "X-Region",
    operator: "=",
    paramValue: "west",
  };
  const handleOk = renderImportRule([existing]);
  const sample = "curl https://api.example.com/orders/123";
  parseSample(sample);
  fireEvent.click(screen.getByRole("radio", { name: /\/orders\/\{id\}/ }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  parseSample(sample);
  expect(screen.getByRole("radio", { name: /\/orders\/123/ }).checked).toBe(
    true,
  );
  fireEvent.click(screen.getByRole("radio", { name: /\/orders\/\*\*/ }));
  expect(screen.getByText("uri match / /orders/**")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(handleOk).not.toHaveBeenCalled();
  await saveRule();
  expect(handleOk.mock.calls[0][0].ruleConditions).toEqual([
    existing,
    {
      paramType: "uri",
      operator: "match",
      paramName: "/",
      paramValue: "/orders/**",
    },
    {
      paramType: "req_method",
      operator: "=",
      paramName: "/",
      paramValue: "GET",
    },
  ]);
});

async function saveRule() {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "SHENYU.COMMON.SURE" }));
  });
}

it("replaces the untouched condition and submits the reviewed request fields", () => {
  const { component, handleOk } = createRule();
  const conditions = sampleConditions();
  component.setState({ importVisible: true });
  component.handleImportApply(conditions);

  expect(component.state.importVisible).toBe(false);
  expect(component.state.ruleConditions).toEqual(conditions);
  component.handleSubmit({ preventDefault: jest.fn() });

  expect(handleOk).toHaveBeenCalledWith(
    {
      name: "Imported rule",
      matchMode: 0,
      logged: false,
      enabled: true,
      matchRestful: false,
      sort: 0,
      handle: "{}",
      ruleConditions: [
        {
          paramType: "uri",
          operator: "=",
          paramName: "/",
          paramValue: "/orders/*",
        },
        {
          paramType: "req_method",
          operator: "=",
          paramName: "/",
          paramValue: "GET",
        },
        { paramType: "query", operator: "=", paramName: "id", paramValue: "1" },
      ],
    },
    expect.any(Function),
  );
});

it("appends reviewed conditions without discarding an existing condition", () => {
  const existing = {
    paramType: "header",
    operator: "=",
    paramName: "X-Tenant",
    paramValue: "gray",
  };
  const { component } = createRule([existing]);
  const additions = sampleConditions();
  component.handleImportApply(additions);
  expect(component.state.ruleConditions).toEqual([existing, ...additions]);
});

it.each(["gray", "%20gray%20"])(
  "does not save duplicate conditions after importing tenant=%s twice",
  async (sampleTenant) => {
    const existing = {
      id: "saved-condition",
      paramType: "query",
      operator: "=",
      paramName: "tenant",
      paramValue: "gray",
    };
    const handleOk = renderImportRule([existing]);

    const importSample = (tenant) => {
      applySample(
        `curl 'https://api.example.com/orders/123?tenant=${tenant}'`,
        "Query tenant",
      );
    };

    importSample(sampleTenant);
    importSample(sampleTenant);
    importSample("blue");
    expect(handleOk).not.toHaveBeenCalled();
    await saveRule();

    expect(handleOk).toHaveBeenCalledWith(
      expect.objectContaining({
        matchMode: "0",
        sort: 1,
        ruleConditions: [
          existing,
          {
            paramType: "uri",
            operator: "=",
            paramName: "/",
            paramValue: "/orders/123",
          },
          {
            paramType: "req_method",
            operator: "=",
            paramName: "/",
            paramValue: "GET",
          },
          {
            paramType: "query",
            operator: "=",
            paramName: "tenant",
            paramValue: "blue",
          },
        ],
      }),
      expect.any(Function),
    );
  },
);

it("keeps the saved header spelling when importing the same header in lower case", async () => {
  const savedHeader = {
    id: "saved-header",
    paramType: "header",
    operator: "=",
    paramName: "X-Version",
    paramValue: "v2",
  };
  const savedPath = {
    id: "saved-path",
    paramType: "uri",
    operator: "=",
    paramName: "/",
    paramValue: "/orders/123",
  };
  const handleOk = renderImportRule([savedHeader, savedPath]);

  applySample(
    "curl 'https://api.example.com/orders/123' -H 'x-version: v2'",
    "Header x-version",
  );
  applySample(
    "curl 'https://api.example.com/orders/123' -H 'x-version: V2'",
    "Header x-version",
  );
  expect(handleOk).not.toHaveBeenCalled();
  await saveRule();

  expect(handleOk).toHaveBeenCalledWith(
    expect.objectContaining({
      matchMode: "0",
      sort: 1,
      ruleConditions: [
        savedHeader,
        savedPath,
        {
          paramType: "req_method",
          operator: "=",
          paramName: "/",
          paramValue: "GET",
        },
        {
          paramType: "header",
          operator: "=",
          paramName: "x-version",
          paramValue: "V2",
        },
      ],
    }),
    expect.any(Function),
  );
});

it("keeps a header changed to isBlank when importing an empty header", async () => {
  const savedHeader = {
    id: "saved-header",
    paramType: "header",
    operator: "=",
    paramName: "X-Version",
    paramValue: "v2",
  };
  const savedPath = {
    id: "saved-path",
    paramType: "uri",
    operator: "=",
    paramName: "/",
    paramValue: "/orders/123",
  };
  const handleOk = renderImportRule([savedHeader, savedPath]);
  const [headerOperator] = screen.getAllByRole("combobox", {
    name: "SHENYU.CONDITION.OPERATOR",
  });
  fireEvent.click(headerOperator);
  fireEvent.click(screen.getByRole("option", { name: /Is blank$/ }));

  const sample = [
    "GET /orders/123 HTTP/1.1",
    "Host: api.example.com",
    "x-version:",
    "",
    "",
  ].join("\r\n");
  applySample(sample, "Header x-version");
  expect(handleOk).not.toHaveBeenCalled();
  await saveRule();

  expect(handleOk).toHaveBeenCalledWith(
    expect.objectContaining({
      matchMode: "0",
      sort: 1,
      ruleConditions: [
        { ...savedHeader, operator: "isBlank" },
        savedPath,
        {
          paramType: "req_method",
          operator: "=",
          paramName: "/",
          paramValue: "GET",
        },
      ],
    }),
    expect.any(Function),
  );
});

it("keeps a saved exact URI when importing the same path with the default name", async () => {
  const savedQuery = {
    id: "saved-query",
    paramType: "query",
    operator: "=",
    paramName: "tenant",
    paramValue: "gray",
  };
  const savedPath = {
    id: "saved-path",
    paramType: "uri",
    operator: "=",
    paramName: "path",
    paramValue: "/orders/123",
  };
  const handleOk = renderImportRule([savedQuery, savedPath]);

  applySample("curl 'https://api.example.com/orders/123'", "HTTP method");
  expect(handleOk).not.toHaveBeenCalled();
  await saveRule();

  expect(handleOk).toHaveBeenCalledWith(
    expect.objectContaining({
      matchMode: "0",
      sort: 1,
      ruleConditions: [savedQuery, savedPath],
    }),
    expect.any(Function),
  );
});

it("skips equal method and domain rows with saved placeholder names", async () => {
  const savedMethod = {
    id: "saved-method",
    paramType: "req_method",
    operator: "=",
    paramName: "method",
    paramValue: "GET",
  };
  const savedPath = {
    id: "saved-path",
    paramType: "uri",
    operator: "=",
    paramName: "/",
    paramValue: "/orders/123",
  };
  const savedDomain = {
    id: "saved-domain",
    paramType: "domain",
    operator: "=",
    paramName: "hostname",
    paramValue: "api.example.com",
  };
  const handleOk = renderImportRule([savedMethod, savedPath, savedDomain]);

  applySample("curl 'https://api.example.com/orders/123'", "Request URI host");
  applySample(
    "curl -X POST 'https://canary.example.com/orders/123'",
    "Request URI host",
  );
  expect(handleOk).not.toHaveBeenCalled();
  await saveRule();

  expect(handleOk).toHaveBeenCalledTimes(1);
  expect(handleOk).toHaveBeenCalledWith(
    expect.objectContaining({
      matchMode: "0",
      sort: 1,
      ruleConditions: [
        savedMethod,
        savedPath,
        savedDomain,
        {
          paramType: "req_method",
          operator: "=",
          paramName: "/",
          paramValue: "POST",
        },
        {
          paramType: "domain",
          operator: "=",
          paramName: "/",
          paramValue: "canary.example.com",
        },
      ],
    }),
    expect.any(Function),
  );
});

it("keeps a saved equals URI and appends a different path", async () => {
  const savedPath = {
    id: "saved-path",
    paramType: "uri",
    operator: "equals",
    paramName: "path",
    paramValue: "/orders/123",
  };
  const handleOk = renderImportRule([savedPath]);

  applySample("curl 'https://api.example.com/orders/123'", "HTTP method");
  applySample("curl 'https://api.example.com/orders/456'", "HTTP method");
  expect(handleOk).not.toHaveBeenCalled();
  await saveRule();

  expect(handleOk).toHaveBeenCalledWith(
    expect.objectContaining({
      ruleConditions: [
        savedPath,
        {
          paramType: "uri",
          operator: "=",
          paramName: "/",
          paramValue: "/orders/456",
        },
      ],
    }),
    expect.any(Function),
  );
});

it("keeps invalid-condition feedback on the shared dashboard feedback API", () => {
  const { component, handleOk } = createRule();
  component.handleSubmit({ preventDefault: jest.fn() });
  expect(handleOk).not.toHaveBeenCalled();
  expect(message.destroy).toHaveBeenCalled();
  expect(message.error).toHaveBeenCalledWith("Line 1 condition is incomplete");
});
