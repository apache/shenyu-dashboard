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
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { message } from "../../components/ui/feedback";
import {
  getApi,
  getApiDetail,
  getApiMockRequest,
  getRootTag,
  getTagDetail,
  updateApi,
} from "../../services/api";
import ApiDoc from "./ApiDoc";

jest.mock("../../services/api", () => ({
  getApi: jest.fn(),
  getApiDetail: jest.fn(),
  getApiMockRequest: jest.fn(),
  getRootTag: jest.fn(),
  getTagDetail: jest.fn(),
  updateApi: jest.fn(),
}));
jest.mock("../../components/ui/feedback", () => ({
  message: { error: jest.fn(), success: jest.fn() },
}));
jest.mock("../../utils/IntlUtils", () => ({ getIntlContent: (key) => key }));
jest.mock("../../utils/AuthButton", () => () => null);

const orders = {
  id: "orders",
  apiPath: "/orders",
  apiDesc: "List orders",
  contextPath: "/shop",
  httpMethod: 0,
  consume: "*/*",
  produce: "*/*",
  version: "1.0",
  rpcType: "http",
  state: 1,
  apiOwner: "shop",
  apiSource: 3,
  document: "{}",
  tags: [],
};
const users = {
  ...orders,
  id: "users",
  apiPath: "/users",
  apiDesc: "List users",
};
const tags = {
  shop: { id: "shop", name: "Shop" },
  archive: { id: "archive", name: "Archive" },
};
const apis = { orders, users };
const ok = (data) => ({ code: 200, data });

beforeEach(async () => {
  jest.resetAllMocks();
  getRootTag.mockResolvedValue(ok(Object.values(tags)));
  getTagDetail.mockImplementation(async (id) => ok({ ...tags[id] }));
  getApi.mockResolvedValue(ok({ dataList: Object.values(apis) }));
  getApiDetail.mockImplementation(async (id) => ok(apis[id]));
  getApiMockRequest.mockImplementation(async (id) =>
    ok({ url: `/saved/${id}` }),
  );

  render(<ApiDoc.WrappedComponent dispatch={jest.fn()} />);
  const root = await screen.findByRole("treeitem", { name: /Shop/ });
  fireEvent.click(within(root).getByRole("button"));
  await screen.findByRole("treeitem", { name: /\/orders/ });
});

function selectNode(name) {
  fireEvent.click(screen.getByRole("treeitem", { name }));
}

it("does not load a mock for API details that arrive after switching APIs", async () => {
  const detail = Promise.withResolvers();
  getApiDetail.mockReturnValueOnce(detail.promise);
  selectNode(/\/orders/);
  expect(getApiDetail).toHaveBeenCalledWith("orders");
  selectNode(/\/users/);
  await screen.findByText("List users");

  await act(async () => detail.resolve(ok(orders)));

  expect(screen.getByText("List users")).not.toBeNull();
  expect(getApiMockRequest.mock.calls).toEqual([["users"]]);
});

it("keeps the selected API's debug URL when the previous mock arrives last", async () => {
  const pending = Promise.withResolvers();
  getApiMockRequest.mockReturnValueOnce(pending.promise);
  selectNode(/\/orders/);
  await waitFor(() => expect(getApiMockRequest).toHaveBeenCalledWith("orders"));
  selectNode(/\/users/);
  await screen.findByText("List users");
  fireEvent.click(screen.getByRole("tab", { name: /INTERFACE\.DEBUG/ }));
  await screen.findByDisplayValue("/saved/users");

  await act(async () => pending.resolve(ok({ url: "/saved/orders" })));

  expect(screen.getByDisplayValue("/saved/users")).not.toBeNull();
});

it("skips loading the API list when tag details arrive after selecting an API", async () => {
  const detail = Promise.withResolvers();
  getTagDetail.mockReturnValueOnce(detail.promise);
  selectNode(/Archive/);
  expect(getTagDetail).toHaveBeenCalledWith("archive");
  selectNode(/\/users/);
  await screen.findByText("List users");

  await act(async () => detail.resolve(ok({ ...tags.archive })));

  expect(getApi).not.toHaveBeenCalledWith("archive");
  expect(screen.getByText("List users")).not.toBeNull();
});

it("keeps the selected API when the previous tag's API list arrives last", async () => {
  const list = Promise.withResolvers();
  getApi.mockReturnValueOnce(list.promise);
  selectNode(/Archive/);
  await waitFor(() => expect(getApi).toHaveBeenCalledWith("archive"));
  selectNode(/\/users/);
  await screen.findByText("List users");

  await act(async () => list.resolve(ok({ dataList: [] })));

  expect(screen.getByText("List users")).not.toBeNull();
});

async function saveOrders() {
  selectNode(/\/orders/);
  await screen.findByText("List orders");
  const reload = Promise.withResolvers();
  updateApi.mockResolvedValue({ code: 200, message: "saved" });
  getApiDetail.mockReturnValueOnce(reload.promise);
  fireEvent.click(screen.getByText("SHENYU.BUTTON.SYSTEM.EDIT"));
  const dialog = screen
    .getByText("SHENYU.DOCUMENT.APIDOC.TITLE")
    .closest('[role="dialog"]');
  fireEvent.click(
    within(dialog).getByRole("button", { name: "SHENYU.COMMON.SURE" }),
  );
  await waitFor(() =>
    expect(getApiDetail.mock.calls).toEqual([["orders"], ["orders"]]),
  );
  return reload;
}

const reloadError = { code: 500, message: "Orders unavailable" };

it.each([
  ["successful", ok(orders)],
  ["failed", reloadError],
])(
  "ignores a %s detail reload after switching away from an edited API",
  async (_, response) => {
    const reload = await saveOrders();
    selectNode(/\/users/);
    await screen.findByText("List users");

    await act(async () => reload.resolve(response));

    expect(message.error).not.toHaveBeenCalled();
    expect(screen.getByText("List users")).not.toBeNull();
  },
);

it("reports a failed detail reload while the edited API is still selected", async () => {
  const reload = await saveOrders();

  await act(async () => reload.resolve(reloadError));

  expect(message.error).toHaveBeenCalledWith("Orders unavailable");
});
