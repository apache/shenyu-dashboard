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
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { renderWithProviders } from "../../../../tests/renderWithProviders";
import { message } from "../../../components/ui/feedback";
import registry from "../../../models/registry";
import createApp from "../../../runtime/createApp";
import {
  getRegistryDetail,
  getRegistryList,
  insertOrUpdateRegistry,
} from "../../../services/api";
import Registry from "./index";

jest.mock("../../../services/api", () => ({
  getRegistryDetail: jest.fn(),
  getRegistryList: jest.fn(),
  insertOrUpdateRegistry: jest.fn(),
}));
jest.mock("../../../utils/IntlUtils", () => ({
  getCurrentLocale: jest.fn(),
  getIntlContent: (key) => key,
}));

function createRegistryApp() {
  const app = createApp({ history: createMemoryHistory() });
  app.model({
    namespace: "global",
    state: {
      language: "en-US",
      permissions: { button: [{ perms: "system:registry:edit" }] },
    },
  });
  app.model({ namespace: "loading", state: { effects: {} } });
  app.model({
    ...registry,
    effects: { ...registry.effects },
    reducers: { ...registry.reducers },
  });
  app.start();
  return app;
}

it("keeps the registry draft after a rejected update and refreshes the list only on success", async () => {
  const saved = {
    id: "row-1",
    registryId: "orders",
    protocol: "zookeeper",
    address: "127.0.0.1:2181",
    username: "reader",
    namespace: "orders-ns",
    group: "default",
  };
  const edited = { ...saved, address: "127.0.0.1:2182" };
  const page = (row) => ({
    code: 200,
    data: { dataList: [{ ...row }], page: { totalCount: 1 } },
  });
  getRegistryList
    .mockResolvedValueOnce(page(saved))
    .mockResolvedValueOnce(page(edited));
  getRegistryDetail.mockResolvedValueOnce({ code: 200, data: { ...saved } });
  insertOrUpdateRegistry
    .mockResolvedValueOnce({ code: 500, message: "Registry update rejected" })
    .mockResolvedValueOnce({ code: 200 });

  const app = createRegistryApp();
  const { unmount } = renderWithProviders(<Registry />, {
    store: app._store, // eslint-disable-line no-underscore-dangle
  });
  const addressField = "SHENYU.REGISTRY.ADDRESS.INPUT";
  const success = "SHENYU.COMMON.RESPONSE.UPDATE.SUCCESS";
  const save = () => fireEvent.click(screen.getByText("SHENYU.COMMON.SURE"));

  try {
    await screen.findByText(saved.address);
    fireEvent.click(screen.getByText("SHENYU.SYSTEM.EDITOR"));
    const input = await screen.findByPlaceholderText(addressField);
    expect(getRegistryDetail).toHaveBeenCalledWith({ id: saved.id });
    expect(input.value).toBe(saved.address);
    fireEvent.change(input, { target: { value: edited.address } });
    save();

    await screen.findByText("Registry update rejected");
    expect(insertOrUpdateRegistry.mock.calls).toStrictEqual([[edited]]);
    expect(screen.queryByText(success)).toBeNull();
    expect(screen.getByPlaceholderText(addressField).value).toBe(
      edited.address,
    );
    expect(getRegistryList).toHaveBeenCalledTimes(1);
    expect(screen.getByText(saved.address)).toBeTruthy();
    expect(screen.queryByText(edited.address)).toBeNull();

    save();
    await screen.findByText(success);
    await screen.findByText(edited.address);
    expect(insertOrUpdateRegistry.mock.calls).toStrictEqual([
      [edited],
      [edited],
    ]);
    expect(getRegistryList).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(saved.address)).toBeNull();
    await waitFor(() =>
      expect(screen.queryByPlaceholderText(addressField)).toBeNull(),
    );
  } finally {
    unmount();
    app.unmodel("registry");
    message.destroy();
  }
});
