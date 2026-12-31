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
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { renderWithProviders } from "../../../../tests/renderWithProviders";
import { message } from "../../../components/ui/feedback";
import registry from "../../../models/registry";
import createApp from "../../../runtime/createApp";
import {
  batchDeleteRegistry,
  getRegistryList,
  insertOrUpdateRegistry,
} from "../../../services/api";
import Registry from "./index";

jest.mock("../../../services/api", () => ({
  batchDeleteRegistry: jest.fn(),
  getRegistryList: jest.fn(),
  insertOrUpdateRegistry: jest.fn(),
}));
jest.mock("../../../utils/IntlUtils", () => ({
  getCurrentLocale: jest.fn(),
  getIntlContent: (key) => key,
}));

const saved = {
  id: "row-1",
  registryId: "orders-east",
  protocol: "zookeeper",
  address: "127.0.0.1:2181",
};
const other = {
  id: "row-2",
  registryId: "billing",
  protocol: "nacos",
  address: "127.0.0.1:8848",
};
const filteredQuery = {
  registryId: "orders",
  address: "2181",
  currentPage: 1,
  pageSize: 12,
};

function page(...rows) {
  return {
    code: 200,
    data: {
      dataList: rows.map((row) => ({ ...row })),
      page: { totalCount: rows.length },
    },
  };
}

const idFilter = () =>
  screen.getByPlaceholderText("SHENYU.REGISTRY.REGISTRY_ID");
const addressFilter = () =>
  screen.getByPlaceholderText("SHENYU.REGISTRY.ADDRESS");

function expectActiveFilters() {
  expect(idFilter().value).toBe(filteredQuery.registryId);
  expect(addressFilter().value).toBe(filteredQuery.address);
}

let app;
async function openFilteredList(permission) {
  getRegistryList
    .mockResolvedValueOnce(page(saved, other))
    .mockResolvedValueOnce(page(saved));
  app = createApp({ history: createMemoryHistory() });
  app.model({
    namespace: "global",
    state: {
      language: "en-US",
      permissions: {
        button: [
          { perms: "system:registry:list" },
          { perms: `system:registry:${permission}` },
        ],
      },
    },
  });
  app.model({ namespace: "loading", state: { effects: {} } });
  app.model({
    ...registry,
    effects: { ...registry.effects },
    reducers: { ...registry.reducers },
  });
  app.start();
  renderWithProviders(<Registry />, {
    store: app._store, // eslint-disable-line no-underscore-dangle
  });

  await screen.findByText(other.registryId);
  fireEvent.change(idFilter(), { target: { value: filteredQuery.registryId } });
  fireEvent.change(addressFilter(), {
    target: { value: filteredQuery.address },
  });
  fireEvent.click(screen.getByText("SHENYU.SYSTEM.SEARCH"));
  await screen.findByText(saved.registryId);
  expect(getRegistryList).toHaveBeenLastCalledWith(filteredQuery);
  expect(screen.queryByText(other.registryId)).toBeNull();
}

afterEach(() => {
  cleanup();
  app.unmodel("registry");
  message.destroy();
  jest.resetAllMocks();
});

it("keeps the draft after a rejected create and clears the filters on successful retry", async () => {
  await openFilteredList("add");
  const draft = {
    registryId: "inventory",
    protocol: "zookeeper",
    address: "127.0.0.1:2182",
    username: "",
    namespace: "",
    group: "",
  };
  getRegistryList.mockResolvedValueOnce(
    page(saved, other, { ...draft, id: "row-3" }),
  );
  insertOrUpdateRegistry
    .mockResolvedValueOnce({ code: 500, message: "Registry creation rejected" })
    .mockResolvedValueOnce({ code: 200 });

  const success = "SHENYU.COMMON.RESPONSE.ADD.SUCCESS";
  const save = () => fireEvent.click(screen.getByText("SHENYU.COMMON.SURE"));
  fireEvent.click(screen.getByText("SHENYU.SYSTEM.ADDDATA"));
  const field = (name) =>
    screen.getByPlaceholderText(`SHENYU.REGISTRY.${name}.INPUT`);
  await act(async () => {
    fireEvent.change(field("REGISTRY_ID"), {
      target: { value: draft.registryId },
    });
    fireEvent.change(field("PROTOCOL"), { target: { value: draft.protocol } });
    fireEvent.change(field("ADDRESS"), { target: { value: draft.address } });
  });
  save();

  await screen.findByText("Registry creation rejected");
  expect(insertOrUpdateRegistry.mock.calls).toEqual([[draft]]);
  expect(screen.queryByText(success)).toBeNull();
  expect(field("REGISTRY_ID").value).toBe(draft.registryId);
  expect(field("PROTOCOL").value).toBe(draft.protocol);
  expect(field("ADDRESS").value).toBe(draft.address);
  expectActiveFilters();
  expect(getRegistryList).toHaveBeenCalledTimes(2);
  expect(screen.getByText(saved.registryId)).toBeTruthy();
  expect(screen.queryByText(draft.registryId)).toBeNull();

  save();
  await screen.findByText(success);
  await screen.findByText(draft.registryId);
  expect(insertOrUpdateRegistry.mock.calls).toEqual([[draft], [draft]]);
  expect(getRegistryList).toHaveBeenCalledTimes(3);
  expect(getRegistryList).toHaveBeenLastCalledWith({
    registryId: "",
    address: "",
    currentPage: 1,
    pageSize: 12,
  });
  expect(idFilter().value).toBe("");
  expect(addressFilter().value).toBe("");
  expect(screen.getByText(other.registryId)).toBeTruthy();
  await waitFor(() =>
    expect(
      screen.queryByPlaceholderText("SHENYU.REGISTRY.REGISTRY_ID.INPUT"),
    ).toBeNull(),
  );
});

it("keeps the row selected after a rejected delete and reloads the filtered list on retry", async () => {
  await openFilteredList("delete");
  getRegistryList.mockResolvedValueOnce(page());
  batchDeleteRegistry
    .mockResolvedValueOnce({ code: 500, message: "Registry is in use" })
    .mockResolvedValueOnce({ code: 200 });
  const payload = { list: [saved.id] };
  const success = "SHENYU.COMMON.RESPONSE.DELETE.SUCCESS";
  const checkbox = () =>
    within(screen.getByText(saved.registryId).closest("tr")).getByRole(
      "checkbox",
    );
  const confirmDelete = () => {
    fireEvent.click(screen.getByText("SHENYU.COMMON.DELETE.NAME"));
    fireEvent.click(screen.getByText("SHENYU.COMMON.SURE"));
  };
  fireEvent.click(checkbox());
  confirmDelete();

  await screen.findByText("Registry is in use");
  expect(batchDeleteRegistry.mock.calls).toStrictEqual([[payload]]);
  expect(screen.queryByText(success)).toBeNull();
  expect(getRegistryList).toHaveBeenCalledTimes(2);
  expectActiveFilters();
  expect(checkbox().checked).toBe(true);

  confirmDelete();
  await screen.findByText(success);
  await screen.findByText("No Result");
  expect(batchDeleteRegistry.mock.calls).toStrictEqual([[payload], [payload]]);
  expect(getRegistryList).toHaveBeenCalledTimes(3);
  expect(getRegistryList).toHaveBeenLastCalledWith(filteredQuery);
  expectActiveFilters();
  expect(screen.queryByText(saved.registryId)).toBeNull();
});
