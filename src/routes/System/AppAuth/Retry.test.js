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

import "regenerator-runtime/runtime";
import React from "react";
import { createMemoryHistory } from "history";
import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { renderWithProviders } from "../../../../tests/renderWithProviders";
import { message } from "../../../components/ui/feedback";
import auth from "../../../models/auth";
import createApp from "../../../runtime/createApp";
import {
  addAuthData,
  deleteAuths,
  findAuthData,
  getAllAuths,
  getfetchMetaGroup,
  updateAuthData,
} from "../../../services/api";
import AppAuth from "./index";

jest.mock("../../../services/api", () => ({
  addAuthData: jest.fn(),
  deleteAuths: jest.fn(),
  findAuthData: jest.fn(),
  getAllAuths: jest.fn(),
  getfetchMetaGroup: jest.fn(),
  updateAuthData: jest.fn(),
}));
jest.mock("../../../utils/IntlUtils", () => ({
  getCurrentLocale: jest.fn(),
  getIntlContent: (key) => key,
}));

const saved = {
  id: "auth-orders",
  appKey: "orders-key",
  appSecret: "fixture-secret",
  userId: "orders-user",
  phone: "13800000001",
  open: true,
  enabled: false,
};
const other = {
  ...saved,
  id: "auth-stock",
  appKey: "stock-key",
  userId: "stock-user",
};
const namespaceId = "orders-ns";
const phoneQuery = {
  appKey: null,
  phone: saved.phone,
  currentPage: 1,
  pageSize: 12,
  namespaceId,
};
const firstPage = Array.from({ length: phoneQuery.pageSize }, (_, index) => ({
  ...saved,
  id: `auth-${index}`,
  appKey: `key-${index}`,
  userId: `user-${index}`,
}));

function page(rows, totalCount = rows.length) {
  return {
    code: 200,
    data: { dataList: rows.map((row) => ({ ...row })), page: { totalCount } },
  };
}

let app;
function renderAppAuth(permission) {
  app = createApp({ history: createMemoryHistory() });
  app.model({
    namespace: "global",
    state: {
      language: "en-US",
      currentNamespaceId: namespaceId,
      permissions: {
        button: [
          { perms: "system:authen:list" },
          { perms: `system:authen:${permission}` },
        ],
      },
    },
  });
  app.model({ namespace: "loading", state: { effects: {} } });
  app.model({
    ...auth,
    effects: { ...auth.effects },
    reducers: { ...auth.reducers },
  });
  app.start();
  renderWithProviders(<AppAuth />, {
    store: app._store, // eslint-disable-line no-underscore-dangle
  });
}

afterEach(() => {
  cleanup();
  app.unmodel("auth");
  message.destroy();
  jest.resetAllMocks();
});

function changeField(placeholder, value) {
  fireEvent.change(screen.getByPlaceholderText(placeholder), {
    target: { value },
  });
}

async function search(permission, query, rows, totalCount) {
  const unrelated = {
    ...saved,
    id: "auth-unrelated",
    appKey: "unrelated-key",
    phone: "13800000002",
  };
  getAllAuths
    .mockResolvedValueOnce(page([unrelated]))
    .mockResolvedValueOnce(page(rows, totalCount));
  renderAppAuth(permission);
  await screen.findByText(unrelated.appKey);
  if (query.appKey) {
    changeField("SHENYU.AUTH.INPUTAPPKEY", query.appKey);
  }
  changeField("SHENYU.AUTH.TELPHONE", query.phone);
  fireEvent.click(screen.getByText("SHENYU.SYSTEM.SEARCH"));
  await screen.findByText(rows[0].appKey);
  expect(getAllAuths).toHaveBeenLastCalledWith(query);
}

async function openSecondPage(permission) {
  const total = firstPage.length + 2;
  await search(permission, phoneQuery, firstPage, total);
  getAllAuths.mockResolvedValueOnce(page([saved, other], total));
  fireEvent.click(screen.getByLabelText("Next"));
  await screen.findByText(saved.appKey);
  expect(getAllAuths).toHaveBeenLastCalledWith({
    ...phoneQuery,
    currentPage: 2,
  });
  getAllAuths.mockClear();
}

function expectCurrentPage(number) {
  expect(
    screen.getByLabelText(`Page ${number}`).getAttribute("aria-current"),
  ).toBe("page");
}

function confirm() {
  fireEvent.click(screen.getByText("SHENYU.COMMON.SURE"));
}

it("retains the create draft on rejection and refreshes with both filters and the chosen page size on retry", async () => {
  const filters = { ...phoneQuery, appKey: saved.appKey };
  await search("add", filters, [saved]);
  const query = { ...filters, pageSize: 20 };
  getAllAuths.mockResolvedValueOnce(page([saved]));
  fireEvent.click(screen.getByText("Items per page: 12"));
  const option = await screen.findByRole("option", {
    name: /Items per page: 20$/,
  });
  fireEvent.click(option);
  fireEvent.animationEnd(option.closest("[x-placement]"));
  await waitFor(() => expect(getAllAuths).toHaveBeenLastCalledWith(query));
  getAllAuths.mockClear();

  const draft = {
    appName: "Inventory",
    phone: "13800000003",
    userId: "inventory-user",
    appParam: "read",
    extInfo: "inventory access",
    open: true,
    pathList: ["/inventory/list"],
    namespaceId,
  };
  getfetchMetaGroup.mockResolvedValueOnce({
    code: 200,
    data: { Inventory: [{ path: "/inventory" }] },
  });
  addAuthData
    .mockResolvedValueOnce({ code: 500, message: "Authorization rejected" })
    .mockResolvedValueOnce({ code: 200 });
  getAllAuths.mockResolvedValueOnce(page([saved]));
  const success = "SHENYU.COMMON.RESPONSE.ADD.SUCCESS";

  fireEvent.click(screen.getByText("SHENYU.SYSTEM.ADDDATA"));
  fireEvent.click(await screen.findByText("SHENYU.AUTH.SELECT.APP"));
  fireEvent.click(await screen.findByText(draft.appName));
  fireEvent.change(screen.getByDisplayValue("/inventory"), {
    target: { value: draft.pathList[0] },
  });
  changeField("Phone", draft.phone);
  changeField("UserId", draft.userId);
  changeField("AppParams", draft.appParam);
  changeField("ExpandInfo", draft.extInfo);
  confirm();

  await screen.findByText("Authorization rejected");
  expect(addAuthData.mock.calls).toStrictEqual([[draft]]);
  expect(screen.queryByText(success)).toBeNull();
  expect(getAllAuths).not.toHaveBeenCalled();
  expect(screen.getByDisplayValue(draft.userId)).toBeTruthy();
  expect(screen.getByDisplayValue(draft.pathList[0])).toBeTruthy();
  expect(screen.getByText(saved.appKey)).toBeTruthy();
  expect(screen.queryByText(draft.userId)).toBeNull();

  confirm();
  await screen.findByText(success);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(addAuthData.mock.calls).toStrictEqual([[draft], [draft]]);
  expect(getAllAuths.mock.calls).toStrictEqual([[query]]);
  expect(screen.getByDisplayValue(query.appKey)).toBeTruthy();
  expect(screen.getByDisplayValue(query.phone)).toBeTruthy();
  expect(screen.getByText(saved.appKey)).toBeTruthy();
  expect(screen.queryByText(draft.userId)).toBeNull();
});

it("keeps the draft open and updates the row on page two only after a successful retry", async () => {
  await openSecondPage("edit");
  const detail = {
    ...saved,
    extInfo: "orders access",
    authParamList: [{ appName: "Orders", appParam: "read" }],
    authPathList: [{ id: "path-1", path: "/orders", enabled: false }],
  };
  const edited = { ...detail, userId: "new-owner", namespaceId };
  findAuthData.mockResolvedValueOnce({ code: 200, data: detail });
  updateAuthData
    .mockResolvedValueOnce({ code: 500, message: "Update rejected" })
    .mockResolvedValueOnce({ code: 200 });
  getAllAuths.mockResolvedValueOnce(
    page([edited, other], firstPage.length + 2),
  );
  const success = "SHENYU.COMMON.RESPONSE.UPDATE.SUCCESS";

  const row = screen.getByText(saved.appKey).closest("tr");
  fireEvent.click(within(row).getByText("SHENYU.SYSTEM.EDITOR"));
  const input = await screen.findByDisplayValue(saved.userId);
  expect(findAuthData).toHaveBeenCalledWith({ id: saved.id });
  fireEvent.change(input, { target: { value: edited.userId } });
  confirm();

  await screen.findByText("Update rejected");
  expect(updateAuthData.mock.calls).toStrictEqual([[edited]]);
  expect(screen.queryByText(success)).toBeNull();
  expect(getAllAuths).not.toHaveBeenCalled();
  expect(screen.getByDisplayValue(edited.userId)).toBeTruthy();
  expect(screen.getByText(saved.userId)).toBeTruthy();
  expect(screen.queryByText(edited.userId)).toBeNull();
  expectCurrentPage(2);

  confirm();
  await screen.findByText(success);
  await screen.findByText(edited.userId);
  expect(updateAuthData.mock.calls).toStrictEqual([[edited], [edited]]);
  expect(getAllAuths.mock.calls).toStrictEqual([
    [{ ...phoneQuery, currentPage: 2 }],
  ]);
  expect(screen.queryByText(saved.userId)).toBeNull();
  expectCurrentPage(2);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("keeps both rows selected after a rejected batch delete and returns to the filtered first page on retry", async () => {
  await openSecondPage("delete");
  const payload = { list: [saved.id, other.id] };
  deleteAuths
    .mockResolvedValueOnce({ code: 500, message: "Authorizations in use" })
    .mockResolvedValueOnce({ code: 200 });
  getAllAuths.mockResolvedValueOnce(page(firstPage));
  const success = "SHENYU.COMMON.RESPONSE.DELETE.SUCCESS";
  const checkbox = (row) =>
    within(screen.getByText(row.appKey).closest("tr")).getByRole("checkbox");
  const confirmDelete = () => {
    fireEvent.click(screen.getByText("SHENYU.SYSTEM.DELETEDATA"));
    confirm();
  };

  fireEvent.click(checkbox(saved));
  fireEvent.click(checkbox(other));
  confirmDelete();

  await screen.findByText("Authorizations in use");
  expect(deleteAuths.mock.calls).toStrictEqual([[payload]]);
  expect(screen.queryByText(success)).toBeNull();
  expect(getAllAuths).not.toHaveBeenCalled();
  expectCurrentPage(2);
  expect(checkbox(saved).checked).toBe(true);
  expect(checkbox(other).checked).toBe(true);

  confirmDelete();
  await screen.findByText(success);
  await screen.findByText(firstPage[0].appKey);
  expect(deleteAuths.mock.calls).toStrictEqual([[payload], [payload]]);
  expect(getAllAuths.mock.calls).toStrictEqual([[phoneQuery]]);
  expectCurrentPage(1);
  expect(screen.queryByText(saved.appKey)).toBeNull();
  expect(screen.queryByText(other.appKey)).toBeNull();
});
