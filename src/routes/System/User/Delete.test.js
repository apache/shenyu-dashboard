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
import { fireEvent, screen, within } from "@testing-library/react";
import { renderWithProviders } from "../../../../tests/renderWithProviders";
import { message } from "../../../components/ui/feedback";
import manage from "../../../models/manage";
import createApp from "../../../runtime/createApp";
import { deleteUser, getAllUsers } from "../../../services/api";
import User from "./index";

jest.mock("./DataPermModal", () => () => null);
jest.mock("../../../services/api", () => ({
  deleteUser: jest.fn(),
  getAllUsers: jest.fn(),
}));
jest.mock("../../../utils/IntlUtils", () => ({
  getCurrentLocale: jest.fn(),
  getIntlContent: (key) => key,
}));

function confirmDelete() {
  fireEvent.click(screen.getByText("SHENYU.SYSTEM.DELETEDATA"));
  fireEvent.click(screen.getByText("SHENYU.COMMON.SURE"));
}

function createUserApp() {
  const app = createApp({ history: createMemoryHistory() });
  app.model({
    namespace: "global",
    state: {
      language: "en-US",
      permissions: { button: [{ perms: "system:manager:delete" }] },
    },
  });
  app.model({ namespace: "role", state: { allRoles: [{ id: "reader" }] } });
  app.model({ namespace: "loading", state: { effects: {} } });
  app.model({
    ...manage,
    effects: { ...manage.effects },
    reducers: { ...manage.reducers },
  });
  app.start();
  return app;
}

it("keeps the last user selected after a rejected delete and reloads page one on retry", async () => {
  const users = Array.from({ length: 13 }, (_, i) => ({
    id: String(i + 1),
    userName: `user-${i + 1}`,
    enabled: true,
  }));
  const page = (dataList, totalCount) => ({
    code: 200,
    data: { dataList, page: { totalCount } },
  });
  getAllUsers
    .mockResolvedValueOnce(page(users.slice(0, 12), 13))
    .mockResolvedValueOnce(page(users.slice(12), 13))
    .mockResolvedValueOnce(page(users.slice(0, 12), 12));
  deleteUser
    .mockResolvedValueOnce({ code: 500, message: "User is still in use" })
    .mockResolvedValueOnce({ code: 200 });

  const app = createUserApp();
  const { unmount } = renderWithProviders(<User />, {
    store: app._store, // eslint-disable-line no-underscore-dangle
  });
  try {
    await screen.findByText("user-1");
    fireEvent.click(screen.getByLabelText("Next"));
    const last = await screen.findByText("user-13");
    expect(getAllUsers).toHaveBeenLastCalledWith(
      expect.objectContaining({ currentPage: 2 }),
    );
    fireEvent.click(within(last.closest("tr")).getByRole("checkbox"));
    confirmDelete();

    await screen.findByText("User is still in use");
    expect(deleteUser).toHaveBeenCalledTimes(1);
    expect(deleteUser).toHaveBeenCalledWith({ list: ["13"] });
    expect(
      screen.queryByText("SHENYU.COMMON.RESPONSE.DELETE.SUCCESS"),
    ).toBeNull();
    expect(getAllUsers).toHaveBeenCalledTimes(2);
    expect(screen.getByLabelText("Page 2").getAttribute("aria-current")).toBe(
      "page",
    );
    const row = screen.getByText("user-13").closest("tr");
    expect(within(row).getByRole("checkbox").checked).toBe(true);

    confirmDelete();
    await screen.findByText("SHENYU.COMMON.RESPONSE.DELETE.SUCCESS");
    await screen.findByText("user-1");
    expect(deleteUser).toHaveBeenCalledTimes(2);
    expect(deleteUser).toHaveBeenNthCalledWith(2, { list: ["13"] });
    expect(getAllUsers).toHaveBeenCalledTimes(3);
    expect(getAllUsers).toHaveBeenLastCalledWith({
      currentPage: 1,
      pageSize: 12,
      userName: "",
    });
    expect(screen.queryByText("user-13")).toBeNull();
  } finally {
    unmount();
    app.unmodel("manage");
    message.destroy();
  }
});
