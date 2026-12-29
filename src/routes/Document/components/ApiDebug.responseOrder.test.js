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
import { act, fireEvent, render, waitFor } from "@testing-library/react";
import { message } from "../../../components/ui/feedback";
import fetch from "../../../utils/fetch";
import ApiContext from "./ApiContext";
import ApiDebug from "./ApiDebug";

jest.mock("../../../utils/fetch", () => jest.fn());
jest.mock("../../../services/api", () => ({
  createOrUpdateMockRequest: jest.fn(),
  deleteMockRequest: jest.fn(),
  getApiMockRequest: jest.fn(),
  sandboxProxyGateway: jest.fn(() => "/sandbox"),
}));
jest.mock("../../../components/ui/feedback", () => ({
  message: { error: jest.fn(), success: jest.fn(), warn: jest.fn() },
}));
jest.mock("./HeadersEditor", () => () => <div />);
jest.mock(
  "../../../utils/AuthButton",
  () =>
    ({ children }) =>
      children,
);
jest.mock("@microlink/react-json-view", () => () => <div />);
jest.mock("../../../utils/IntlUtils", () => ({
  getIntlContent: (key) => key,
}));

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function response(body) {
  return {
    text: async () => body,
    headers: { get: () => `signature-${body}` },
  };
}

function debugView(id) {
  return (
    <ApiContext.Provider
      value={{
        apiDetail: { id, apiPath: "/orders", httpMethod: 0 },
        apiMock: {
          id: null,
          host: "",
          port: "",
          url: "https://api.example.test/orders",
          pathVariable: "",
          query: "[]",
          header: "[]",
          body: "{}",
        },
        apiData: { envProps: [] },
      }}
    >
      <ApiDebug key={id} />
    </ApiContext.Provider>
  );
}

it.each(["response", "body"])(
  "keeps a keyed replacement empty after an old successful %s",
  async (stage) => {
    const pending = deferred();
    const oldResponse = response("101");
    if (stage === "body") {
      oldResponse.text = jest.fn(() => pending.promise);
      fetch.mockResolvedValueOnce(oldResponse);
    } else {
      fetch.mockReturnValueOnce(pending.promise);
    }
    const { container, rerender } = render(debugView("api-1"));
    fireEvent.submit(container.querySelector("form"));
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    if (stage === "body") {
      await waitFor(() => expect(oldResponse.text).toHaveBeenCalledTimes(1));
    }

    rerender(debugView("api-2"));
    await act(async () => {
      pending.resolve(stage === "body" ? "101" : oldResponse);
    });

    expect(container.querySelector("pre")).toBeNull();
    expect(message.error).not.toHaveBeenCalled();
  },
);

it.each(["response", "body"])(
  "keeps the latest submitted result when an earlier %s finishes last",
  async (stage) => {
    const first = deferred();
    const second = deferred();
    const oldResponse = response("101");
    if (stage === "body") {
      oldResponse.text = jest.fn(() => first.promise);
      fetch.mockResolvedValueOnce(oldResponse);
    } else {
      fetch.mockReturnValueOnce(first.promise);
    }
    fetch.mockReturnValueOnce(second.promise);
    const { container, getByRole } = render(debugView("api-1"));
    fireEvent.submit(container.querySelector("form"));
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    if (stage === "body") {
      await waitFor(() => expect(oldResponse.text).toHaveBeenCalledTimes(1));
    }
    fireEvent.submit(container.querySelector("form"));
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));

    await act(async () => second.resolve(response("202")));
    expect(container.querySelector("pre").textContent).toBe("202");
    await act(async () =>
      first.resolve(stage === "body" ? "101" : oldResponse),
    );

    expect(container.querySelector("pre").textContent).toBe("202");
    fireEvent.click(
      getByRole("tab", {
        name: "SHENYU.DOCUMENT.APIDOC.INFO.REQUEST.INFORMATION",
      }),
    );
    expect(container.textContent).toContain("signature-202");
    expect(container.textContent).not.toContain("signature-101");
  },
);

it.each(["response", "body"])(
  "ignores an earlier %s failure after another request succeeds",
  async (stage) => {
    const first = deferred();
    if (stage === "body") {
      fetch.mockResolvedValueOnce({
        ...response("101"),
        text: () => first.promise,
      });
    } else {
      fetch.mockReturnValueOnce(first.promise);
    }
    fetch.mockResolvedValueOnce(response("202"));
    const { container } = render(debugView("api-1"));
    fireEvent.submit(container.querySelector("form"));
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    fireEvent.submit(container.querySelector("form"));
    await waitFor(() =>
      expect(container.querySelector("pre")?.textContent).toBe("202"),
    );

    await act(async () => first.reject(new Error("earlier request failed")));

    expect(container.querySelector("pre").textContent).toBe("202");
    expect(message.error).not.toHaveBeenCalled();
  },
);

it("does not replace a newer failure with an older successful result", async () => {
  const first = deferred();
  fetch
    .mockReturnValueOnce(first.promise)
    .mockRejectedValueOnce(new Error("latest request failed"));
  const { container } = render(debugView("api-1"));
  fireEvent.submit(container.querySelector("form"));
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  fireEvent.submit(container.querySelector("form"));
  await waitFor(() => expect(message.error).toHaveBeenCalledTimes(1));

  await act(async () => first.resolve(response("101")));

  expect(container.querySelector("pre")).toBeNull();
  expect(message.error).toHaveBeenCalledTimes(1);
});

it("ignores an old failure after ApiInfo replaces the keyed debug panel", async () => {
  const pending = deferred();
  fetch.mockReturnValueOnce(pending.promise);
  const { container, rerender } = render(debugView("api-1"));
  fireEvent.submit(container.querySelector("form"));
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  rerender(debugView("api-2"));

  await act(async () => pending.reject(new Error("previous API failed")));

  expect(container.querySelector("pre")).toBeNull();
  expect(message.error).not.toHaveBeenCalled();
});

it("reports a failure for the current request", async () => {
  fetch.mockRejectedValueOnce(new Error("current request failed"));
  const { container } = render(debugView("api-1"));
  fireEvent.submit(container.querySelector("form"));

  await waitFor(() =>
    expect(message.error).toHaveBeenCalledWith(
      "SHENYU.DOCUMENT.APIDOC.IMPORT.SWAGGER.NETWORK.ERROR",
    ),
  );
});

it("ignores a pending failure after leaving API debugging", async () => {
  const pending = deferred();
  fetch.mockReturnValueOnce(pending.promise);
  const { container, unmount } = render(debugView("api-1"));
  fireEvent.submit(container.querySelector("form"));
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  unmount();

  await act(async () => pending.reject(new Error("request failed")));

  expect(message.error).not.toHaveBeenCalled();
});
