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
import { fireEvent, render, screen } from "@testing-library/react";
import ImportConditionsModal from "./ImportConditionsModal";

function createModal() {
  const onApply = jest.fn();
  const onCancel = jest.fn();
  const component = new ImportConditionsModal({ onApply, onCancel });
  component.setState = (update) => {
    const next =
      typeof update === "function" ? update(component.state) : update;
    component.state = { ...component.state, ...next };
  };
  return { component, onApply, onCancel };
}

it("selects the path and method after parsing", () => {
  const { component } = createModal();
  component.setState({ text: "curl 'https://api.example.com/orders/123'" });
  component.handleParse();
  expect(component.state.selected).toEqual(["path", "method"]);
  expect(component.state.drafts).toHaveLength(3);
});

it("applies only the conditions the user kept selected", () => {
  const { component, onApply } = createModal();
  component.setState({
    text: "curl 'https://api.example.com/orders?tenant=gray'",
  });
  component.handleParse();
  component.handleToggle("query:0", true);
  component.handleApply();
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", paramValue: "/orders" }),
    expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
    expect.objectContaining({ paramType: "query", paramValue: "gray" }),
  ]);
});

it("does not apply when nothing is selected", () => {
  const { component, onApply } = createModal();
  component.setState({ text: "curl https://api.example.com/a" });
  component.handleParse();
  component.handleToggle("path", false);
  component.handleToggle("method", false);
  component.handleApply();
  expect(onApply).not.toHaveBeenCalled();
});

it("warns about repeated query values and applies only the reviewed first value", () => {
  const { component, onApply } = createModal();
  component.setState({ text: "curl 'https://api.example.com/a?id=1&id=2'" });
  component.handleParse();
  expect(component.state.sample.issues).toEqual([
    expect.objectContaining({ code: "REPEATED_QUERY" }),
  ]);
  expect(component.renderIssues()).not.toBeNull();
  expect(component.state.selected).toEqual(["path", "method"]);
  const queries = component.state.drafts.filter(
    (item) => item.condition.paramType === "query",
  );
  expect(queries).toHaveLength(1);
  component.handleToggle(queries[0].key, true);
  component.handleApply();
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", operator: "=" }),
    expect.objectContaining({ paramType: "req_method" }),
    expect.objectContaining({ paramType: "query", paramValue: "1" }),
  ]);
});

it("clears the parsed state on cancel", () => {
  const { component, onCancel } = createModal();
  component.setState({ text: "curl https://api.example.com/a" });
  component.handleParse();
  component.handleCancel();
  expect(onCancel).toHaveBeenCalled();
  expect(component.state.drafts).toEqual([]);
  expect(component.state.text).toBe("");
});

it("keeps the parsed sample when the input is unsupported", () => {
  const { component, onApply } = createModal();
  component.setState({ text: "curl -I https://api.example.com/a" });
  component.handleParse();
  expect(component.state.sample.issues[0].code).toBe("HEAD_REQUEST");
  component.handleToggle("path", true);
  component.handleApply();
  expect(onApply).toHaveBeenCalled();
});

it("parses and reviews repeated values through the Semi modal controls", () => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: { value: "curl 'https://api.example.com/orders/*?id=1&id=2'" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
  expect(screen.getByText("This sample is only partly supported")).toBeTruthy();
  const checkboxes = screen.getAllByRole("checkbox");
  expect(checkboxes.filter((item) => item.checked)).toHaveLength(2);
  fireEvent.click(screen.getByText("Query id"));
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({
      paramType: "uri",
      operator: "=",
      paramValue: "/orders/*",
    }),
    expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
    expect.objectContaining({
      paramType: "query",
      paramName: "id",
      paramValue: "1",
    }),
  ]);
});

it.each([
  ["Api.Example.com:80", "Api.Example.com"],
  ["api.example.com:8443", "api.example.com"],
  ["api-dev.example.com:8443", "api-dev.example.com"],
  ["localhost:8443", "localhost"],
  ["api.example.com.:8443", "api.example.com."],
  ["127.0.0.1:8443", "127.0.0.1"],
  ["[FE80::1%25eth0]:8443", "[FE80::1%25eth0]"],
  ["[2001:db8::10%25eth_0]:445", "[2001:db8::10%25eth_0]"],
  ["[2001:db8::10%abcd0]:445", "[2001:db8::10%abcd0]"],
  ["[2001:db8::10%12]:445", "[2001:db8::10%12]"],
  ["[::ffff:192.0.2.128]:8443", "[::ffff:192.0.2.128]"],
  ["[::ffff:192.000.2.128]:8443", "[::ffff:192.000.2.128]"],
  ["[2001:0DB8:0:0:0:0:0:10]:8443", "[2001:0DB8:0:0:0:0:0:10]"],
  ["api.example.com:0", "api.example.com"],
  ["api.example.com:00065535", "api.example.com"],
  ["[2001:db8::10]:65535", "[2001:db8::10]"],
  ["[2001:db8::10]", "[2001:db8::10]"],
  ["api.example.com", "api.example.com"],
])("imports the domain condition for Host %s", (authority, host) => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: { value: `GET /orders HTTP/1.1\r\nHost: ${authority}\r\n\r\n` },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
  expect(screen.queryByText("This sample is only partly supported")).toBeNull();
  fireEvent.click(screen.getByText("Request URI host"));
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", paramValue: "/orders" }),
    expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
    {
      paramType: "domain",
      operator: "=",
      paramName: "/",
      paramValue: host,
    },
  ]);
});

it.each([
  ...[
    "api.example.com:65536",
    "[2001:db8::10]:65536",
    "api.example.com:123456789012345678901",
    "api.example.com:",
    "api.example.com:+8443",
    "api.example.com:-1",
    "api.example.com:443x",
    "[2001:db8::10]:8443:80",
  ].map((authority) => [authority, "has an invalid port"]),
  ["api_dev.example.com:8443", "is not a supported authority"],
  ["api.example-.com:8443", "is not a supported authority"],
  ["api.123:8443", "is not a supported authority"],
  ["256.0.0.1:8443", "is not a supported authority"],
  ["[db8:xyz]:8443", "is not a supported authority"],
  ["[2001:::db8]:8443", "is not a supported authority"],
  ["[2001:db8::10%eth_0]:445", "is not a supported authority"],
  ["[2001:db8::10%eth0]:445", "is not a supported authority"],
  ["[2001:db8::10%7]:445", "is not a supported authority"],
  ["api.example.com:8443:80", "is not a supported authority"],
  ["2001:db8::10", "is not a supported authority"],
  [":8443", "is not a supported authority"],
])(
  "warns and applies only path and method for Host %s",
  (authority, reason) => {
    const onApply = jest.fn();
    render(
      <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
    );
    fireEvent.change(screen.getByLabelText("Request sample"), {
      target: { value: `GET /orders HTTP/1.1\r\nHost: ${authority}\r\n\r\n` },
    });
    fireEvent.click(screen.getByRole("button", { name: "Parse" }));
    expect(
      screen.getByText(
        `The Host header ${reason}; no domain condition was generated`,
      ),
    ).toBeTruthy();
    expect(screen.queryByText("Request URI host")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
    expect(onApply).toHaveBeenCalledWith([
      expect.objectContaining({ paramType: "uri", paramValue: "/orders" }),
      expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
    ]);
  },
);

it("warns about a different Host header for an absolute request target", () => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: {
      value: [
        "GET https://api.example.com:8443/orders HTTP/1.1",
        "Host: internal.example.com:8443",
      ].join("\r\n"),
    },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
  expect(
    screen.getByText("The Host header differs from the request URL host"),
  ).toBeTruthy();
  fireEvent.click(screen.getByText("Request URI host"));
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith(
    expect.arrayContaining([
      {
        paramType: "domain",
        operator: "=",
        paramName: "/",
        paramValue: "api.example.com",
      },
    ]),
  );
});

it("does not change the Host fallback for an unparseable absolute target", () => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: {
      value: [
        "GET http://api.example.com:65536/orders HTTP/1.1",
        "Host: internal.example.com:8443",
      ].join("\r\n"),
    },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
  expect(screen.getByText("The request URL cannot be parsed")).toBeTruthy();
  fireEvent.click(screen.getByText("Request URI host"));
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
    {
      paramType: "domain",
      operator: "=",
      paramName: "/",
      paramValue: "internal.example.com:8443",
    },
  ]);
});

it("requires reparsing after the request sample changes", () => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  const sample = screen.getByLabelText("Request sample");
  const parse = screen.getByRole("button", { name: "Parse" });
  const apply = screen.getByRole("button", { name: "Apply selected" });

  fireEvent.change(sample, {
    target: { value: "curl 'https://api.example.com/old?id=1&id=2'" },
  });
  fireEvent.click(parse);
  fireEvent.click(screen.getByText("Query id"));
  expect(apply.disabled).toBe(false);
  expect(screen.getByText("This sample is only partly supported")).toBeTruthy();

  fireEvent.change(sample, {
    target: { value: "curl -X POST https://api.example.com/new" },
  });
  fireEvent.click(apply);
  expect(onApply).not.toHaveBeenCalled();
  expect(apply.disabled).toBe(true);
  expect(screen.queryByText("This sample is only partly supported")).toBeNull();
  expect(screen.queryAllByRole("checkbox")).toHaveLength(0);

  fireEvent.click(parse);
  fireEvent.click(apply);
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", paramValue: "/new" }),
    expect.objectContaining({ paramType: "req_method", paramValue: "POST" }),
  ]);
});
