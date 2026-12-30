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
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { renderWithProviders } from "../../../../tests/renderWithProviders";
import { message } from "../../../components/ui/feedback";
import manage from "../../../models/manage";
import createApp from "../../../runtime/createApp";
import { findUser, getAllUsers, updateUser } from "../../../services/api";
import User from "./index";

jest.mock("./DataPermModal", () => () => null);
jest.mock("../../../services/api", () => ({
  findUser: jest.fn(),
  getAllUsers: jest.fn(),
  updateUser: jest.fn(),
}));
jest.mock("../../../utils/IntlUtils", () => ({
  getCurrentLocale: jest.fn(),
  getIntlContent: (key) => key,
}));

const reader = { id: "reader", roleName: "Reader" };

function createUserApp() {
  const app = createApp({ history: createMemoryHistory() });
  app.model({
    namespace: "global",
    state: {
      language: "en-US",
      permissions: {
        button: [
          { perms: "system:manager:list" },
          { perms: "system:manager:edit" },
        ],
      },
    },
  });
  app.model({ namespace: "role", state: { allRoles: [reader] } });
  app.model({ namespace: "loading", state: { effects: {} } });
  app.model({
    ...manage,
    effects: { ...manage.effects },
    reducers: { ...manage.reducers },
  });
  app.start();
  return app;
}

it("keeps a rejected user edit and reloads the filtered page only after a successful retry", async () => {
  const saved = { id: "13", userName: "alice", enabled: true };
  const edited = { ...saved, userName: "alice-new", enabled: false };
  const payload = { ...edited, roles: [reader.id] };
  const page = (dataList, totalCount = 13) => ({
    code: 200,
    data: { dataList, page: { totalCount } },
  });
  const firstPage = Array.from({ length: 12 }, (_, i) => ({
    id: String(i + 1),
    userName: `alice-${i + 1}`,
    enabled: true,
  }));
  getAllUsers
    .mockResolvedValueOnce(page([], 0))
    .mockResolvedValueOnce(page(firstPage))
    .mockResolvedValueOnce(page([{ ...saved }]))
    .mockResolvedValueOnce(page([{ ...edited }]));
  findUser.mockResolvedValueOnce({
    code: 200,
    data: { ...saved, roles: [reader] },
  });
  updateUser
    .mockResolvedValueOnce({ code: 500, message: "User update rejected" })
    .mockResolvedValueOnce({ code: 200 });

  const app = createUserApp();
  const { unmount } = renderWithProviders(<User />, {
    store: app._store, // eslint-disable-line no-underscore-dangle
  });
  const field = "SHENYU.SYSTEM.USERNAME";
  const success = "SHENYU.COMMON.RESPONSE.UPDATE.SUCCESS";
  const status = () => within(screen.getByRole("dialog")).getByRole("switch");
  const save = () => fireEvent.click(screen.getByText("SHENYU.COMMON.SURE"));

  try {
    fireEvent.change(screen.getByPlaceholderText("SHENYU.SYSTEM.USER.NAME"), {
      target: { value: "alice" },
    });
    fireEvent.click(screen.getByText("SHENYU.SYSTEM.SEARCH"));
    await screen.findByText("alice-1");
    fireEvent.click(screen.getByLabelText("Next"));
    const row = (await screen.findByText(saved.userName)).closest("tr");
    fireEvent.click(within(row).getByText("SHENYU.SYSTEM.EDITOR"));
    const input = await screen.findByPlaceholderText(field);
    expect(findUser).toHaveBeenCalledWith({ id: saved.id });
    expect(input.value).toBe(saved.userName);
    fireEvent.change(input, { target: { value: edited.userName } });
    fireEvent.click(status());
    save();

    await screen.findByText("User update rejected");
    expect(updateUser.mock.calls).toStrictEqual([[payload]]);
    expect(screen.queryByText(success)).toBeNull();
    expect(screen.getByPlaceholderText(field).value).toBe(edited.userName);
    expect(status().checked).toBe(false);
    expect(screen.getByLabelText("alice: SHENYU.SYSTEM.STATUS").checked).toBe(
      true,
    );
    expect(screen.queryByText(edited.userName)).toBeNull();
    expect(getAllUsers).toHaveBeenCalledTimes(3);

    save();
    await screen.findByText(success);
    await screen.findByText(edited.userName);
    expect(
      screen.getByLabelText("alice-new: SHENYU.SYSTEM.STATUS").checked,
    ).toBe(false);
    expect(updateUser.mock.calls).toStrictEqual([[payload], [payload]]);
    expect(getAllUsers).toHaveBeenCalledTimes(4);
    expect(getAllUsers).toHaveBeenLastCalledWith({
      currentPage: 2,
      pageSize: 12,
      userName: "alice",
    });
    expect(screen.queryByText(saved.userName)).toBeNull();
    await waitFor(() =>
      expect(screen.queryByPlaceholderText(field)).toBeNull(),
    );
  } finally {
    unmount();
    app.unmodel("manage");
    message.destroy();
  }
});
