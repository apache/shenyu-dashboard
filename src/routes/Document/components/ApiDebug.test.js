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
import ReactJson from "@microlink/react-json-view";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import fetch from "../../../utils/fetch";
import {
  createOrUpdateMockRequest,
  deleteMockRequest,
  getApiMockRequest,
} from "../../../services/api";
import ApiContext from "./ApiContext";
import ApiDebug from "./ApiDebug";
import { buildEnvironmentHost, isValidHttpUrl } from "../../../utils/UrlUtils";

jest.mock("../../../utils/fetch", () => jest.fn());
jest.mock("../../../services/api", () => ({
  createOrUpdateMockRequest: jest.fn(),
  deleteMockRequest: jest.fn(),
  getApiMockRequest: jest.fn(),
  sandboxProxyGateway: jest.fn(() => "/sandbox"),
}));
jest.mock("./HeadersEditor", () => () => <div />);
jest.mock(
  "../../../utils/AuthButton",
  () =>
    ({ children }) =>
      children,
);
jest.mock("@microlink/react-json-view", () => jest.fn(() => <div />));
jest.mock("../../../utils/IntlUtils", () => ({
  getIntlContent: (key) => key,
}));

const contextValue = {
  apiDetail: { id: "api-1", apiPath: "/orders", httpMethod: 0 },
  apiMock: {
    id: null,
    host: "",
    port: "",
    url: "https://api.example.test/orders",
    pathVariable: "",
    query: "[]",
    header: '[{"index":0,"key":"X-Test","value":"value"}]',
    body: "{}",
  },
  apiData: { envProps: [] },
};

beforeEach(() => {
  fetch.mockResolvedValue({
    text: async () => "{}",
    headers: { get: () => null },
  });
});

it("does not add port 80 to an HTTPS environment without an explicit port", () => {
  expect(buildEnvironmentHost("https://api.example.test")).toBe(
    "https://api.example.test",
  );
});

it("preserves an explicitly configured environment port", () => {
  expect(buildEnvironmentHost("http://api.example.test:8080")).toBe(
    "http://api.example.test:8080",
  );
});

it.each([
  "https://api.example.test/orders",
  "http://api.example.test/orders",
  "https://api.example.test:8443/orders",
  "http://api.example.test:8080/orders",
])(
  "submits a request URL without requiring an explicit port: %s",
  async (requestUrl) => {
    const { container } = render(
      <ApiContext.Provider
        value={{
          ...contextValue,
          apiDetail: { ...contextValue.apiDetail, apiPath: requestUrl },
          apiMock: { ...contextValue.apiMock, url: requestUrl },
        }}
      >
        <ApiDebug />
      </ApiContext.Provider>,
    );

    fireEvent.submit(container.querySelector("form"));

    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(fetch.mock.calls[0][1].body).toContain(requestUrl);
  },
);

it("rejects a non-HTTP request URL before submission", async () => {
  const { container } = render(
    <ApiContext.Provider
      value={{
        ...contextValue,
        apiDetail: {
          ...contextValue.apiDetail,
          apiPath: "ftp://api.example.test/orders",
        },
        apiMock: {
          ...contextValue.apiMock,
          url: "ftp://api.example.test/orders",
        },
      }}
    >
      <ApiDebug />
    </ApiContext.Provider>,
  );

  fireEvent.submit(container.querySelector("form"));

  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
  expect(fetch).not.toHaveBeenCalled();
});

it("validates HTTP(S) URLs with or without an explicit port", () => {
  expect(isValidHttpUrl("https://api.example.test/orders")).toBe(true);
  expect(isValidHttpUrl("http://api.example.test:8080/orders")).toBe(true);
  expect(isValidHttpUrl("ftp://api.example.test/orders")).toBe(false);
});

it("renders a non-JSON response body as literal text instead of HTML", async () => {
  const body =
    '<img id="injected" src="x"><b>upstream</b>\n  <form id="fake"></form>';
  fetch.mockResolvedValue({
    text: async () => body,
    headers: { get: () => null },
  });
  jest.spyOn(console, "error").mockImplementation(() => {});

  const requestUrl = "https://api.example.test/orders";
  const { container } = render(
    <ApiContext.Provider
      value={{
        ...contextValue,
        apiDetail: { ...contextValue.apiDetail, apiPath: requestUrl },
      }}
    >
      <ApiDebug />
    </ApiContext.Provider>,
  );

  fireEvent.submit(container.querySelector("form"));

  await waitFor(() => expect(container.querySelector("pre")).not.toBeNull());
  const pre = container.querySelector("pre");
  expect(pre.textContent).toBe(body);
  expect(pre.children).toHaveLength(0);
  expect(container.querySelector("#injected")).toBeNull();
  expect(container.querySelector("#fake")).toBeNull();
});

it.each([
  "true",
  "false",
  "0",
  "null",
  '""',
  '"true"',
  '"<b>text</b>"',
  "1e400",
  "-1e400",
  "9007199254740993",
  "-0",
  "1.2300",
  '"\\u0061"',
  " \nnull\t",
  "",
])("preserves a primitive or empty response body exactly: %s", async (body) => {
  fetch.mockResolvedValue({
    text: async () => body,
    headers: { get: () => null },
  });
  jest.spyOn(console, "error").mockImplementation(() => {});

  const { container } = render(
    <ApiContext.Provider value={contextValue}>
      <ApiDebug />
    </ApiContext.Provider>,
  );

  expect(container.querySelector("pre")).toBeNull();
  fireEvent.submit(container.querySelector("form"));

  await waitFor(() => expect(container.querySelector("pre")).not.toBeNull());
  expect(container.querySelector("pre").textContent).toBe(body);
  expect(container.querySelector("pre").children).toHaveLength(0);
});

it.each([
  ['{"name":"sample"}', { name: "sample" }],
  ['["sample",1]', ["sample", 1]],
])(
  "keeps the JSON viewer for objects and arrays: %s",
  async (body, expected) => {
    fetch.mockResolvedValue({
      text: async () => body,
      headers: { get: () => null },
    });

    const { container } = render(
      <ApiContext.Provider value={contextValue}>
        <ApiDebug />
      </ApiContext.Provider>,
    );

    fireEvent.submit(container.querySelector("form"));

    await waitFor(() =>
      expect(ReactJson).toHaveBeenCalledWith(
        expect.objectContaining({ src: expected, name: false }),
        expect.anything(),
      ),
    );
    expect(container.querySelector("pre")).toBeNull();
  },
);

it("submits the saved mock url without re-picking an environment", async () => {
  const { container } = render(
    <ApiContext.Provider
      value={{
        ...contextValue,
        apiDetail: { ...contextValue.apiDetail, apiPath: "/orders" },
        apiMock: {
          ...contextValue.apiMock,
          host: "api.example.test",
          url: "https://api.example.test/orders",
        },
      }}
    >
      <ApiDebug />
    </ApiContext.Provider>,
  );

  fireEvent.submit(container.querySelector("form"));

  await waitFor(() => expect(fetch).toHaveBeenCalled());
  expect(fetch.mock.calls[0][1].body).toContain(
    "https://api.example.test/orders",
  );
});

it("saves the mock target as an origin and a path", async () => {
  createOrUpdateMockRequest.mockResolvedValue({ code: 200, message: "ok" });
  getApiMockRequest.mockResolvedValue({
    code: 200,
    message: "ok",
    data: { id: "mock-1" },
  });

  const { getByText } = render(
    <ApiContext.Provider value={contextValue}>
      <ApiDebug />
    </ApiContext.Provider>,
  );

  fireEvent.click(getByText("SHENYU.DOCUMENT.APIDOC.DEBUG.MOCK.SAVE"));

  await waitFor(() =>
    expect(createOrUpdateMockRequest).toHaveBeenCalledTimes(1),
  );
  expect(createOrUpdateMockRequest.mock.calls[0][0]).toMatchObject({
    host: "https://api.example.test",
    url: "/orders",
  });
});

const debugPanel = (mock) => (
  <ApiContext.Provider
    value={{ ...contextValue, apiMock: { ...contextValue.apiMock, ...mock } }}
  >
    <ApiDebug />
  </ApiContext.Provider>
);

const sendRequest = async () => {
  const index = fetch.mock.calls.length;
  fireEvent.click(screen.getByText("SHENYU.DOCUMENT.APIDOC.INFO.SEND.REQUEST"));
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(index + 1));
  return JSON.parse(fetch.mock.calls[index][1].body);
};

it("sends the same GET parameters before and after reopening a saved Query", async () => {
  createOrUpdateMockRequest.mockResolvedValue({ code: 200, message: "ok" });
  getApiMockRequest.mockResolvedValue({ code: 200, data: { id: "mock-1" } });
  const query = '[{"index":0,"key":"q","value":"abc"}]';
  const { unmount } = render(
    debugPanel({
      header: '[{"key":"Content-Type","value":"application/json"}]',
      query,
    }),
  );
  fireEvent.click(screen.getByText("SHENYU.DOCUMENT.APIDOC.DEBUG.MOCK.QUERY"));
  const original = await sendRequest();
  expect(original).toMatchObject({
    httpMethod: "GET",
    querys: query,
    bizParam: { q: "abc" },
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
  });

  fireEvent.click(screen.getByText("SHENYU.DOCUMENT.APIDOC.DEBUG.MOCK.SAVE"));
  await waitFor(() => expect(getApiMockRequest).toHaveBeenCalled());
  const saved = createOrUpdateMockRequest.mock.calls[0][0];
  unmount();
  render(debugPanel(saved));

  expect(await sendRequest()).toEqual(original);
  expect(
    screen.getByRole("tab", { name: /MOCK\.QUERY/, selected: true }),
  ).toBeTruthy();
});

it("restores legacy object fields when the mock arrives after mount", async () => {
  const { rerender } = render(debugPanel({}));
  rerender(
    debugPanel({
      header:
        '{"Content-type":"application/x-www-form-urlencoded; charset=UTF-8","X-Test":"keep"}',
      query: '{"q":"abc"}',
      body: '{"q":"body","page":1}',
    }),
  );
  expect(await sendRequest()).toMatchObject({
    headers: { "X-Test": "keep" },
    bizParam: { q: "abc", page: 1 },
  });

  fireEvent.click(screen.getByText("SHENYU.DOCUMENT.APIDOC.DEBUG.MOCK.BODY"));
  expect(await sendRequest()).toMatchObject({
    headers: { "Content-Type": "application/json", "X-Test": "keep" },
    bizParam: { q: "body", page: 1 },
  });
});

it("keeps inactive Query rows out of a saved JSON request", async () => {
  const query = '[{"key":"q","value":"abc"}]';
  const { rerender } = render(debugPanel({ query, header: null }));
  rerender(
    debugPanel({
      header: JSON.stringify([
        { key: "Content-Type", value: "application/x-www-form-urlencoded" },
        { key: "Content-Type", value: "application/json" },
      ]),
      query,
    }),
  );
  expect((await sendRequest()).bizParam).toEqual({});
});

it("restores a query-only GET saved without a header", async () => {
  render(debugPanel({ header: null, query: '[{"key":"q","value":"abc"}]' }));
  expect(await sendRequest()).toMatchObject({
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    bizParam: { q: "abc" },
  });
});

it("keeps the saved configuration when mock deletion fails", async () => {
  deleteMockRequest.mockResolvedValue({ code: 500, message: "failed" });

  const { container, getByText } = render(
    <ApiContext.Provider
      value={{
        ...contextValue,
        apiMock: { ...contextValue.apiMock, id: "mock-1" },
      }}
    >
      <ApiDebug />
    </ApiContext.Provider>,
  );

  const pathInput = Array.from(container.querySelectorAll("input")).find(
    (i) => i.value === "/orders",
  );
  expect(pathInput).toBeDefined();

  fireEvent.click(getByText("SHENYU.DOCUMENT.APIDOC.DEBUG.MOCK.RESET"));

  await waitFor(() => expect(deleteMockRequest).toHaveBeenCalledWith("mock-1"));
  expect(pathInput.value).toBe("/orders");
});
