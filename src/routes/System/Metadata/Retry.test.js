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
import metadata from "../../../models/metadata";
import createApp from "../../../runtime/createApp";
import {
  deleteMetadata,
  findMetadata,
  getAllMetadata,
  updateMetadata,
} from "../../../services/api";
import Metadata from "./index";

jest.mock("./MetadataTableLoader", () => jest.requireActual("./MetadataTable"));
jest.mock("./AddModalLoader", () => jest.requireActual("./AddModal"));
jest.mock("../../../services/api", () => ({
  deleteMetadata: jest.fn(),
  findMetadata: jest.fn(),
  getAllMetadata: jest.fn(),
  updateMetadata: jest.fn(),
}));
jest.mock("../../../utils/IntlUtils", () => ({
  getCurrentLocale: jest.fn(),
  getIntlContent: (key) => key,
}));

const namespaceId = "orders-ns";
const saved = {
  id: "metadata-1",
  appName: "orders",
  path: "/orders/get",
  pathDesc: "Find an order",
  serviceName: "org.example.OrderService",
  methodName: "getOrder",
  parameterTypes: "java.lang.String",
  rpcType: "dubbo",
  rpcExt: '{"timeout":3000}',
  enabled: false,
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

let app;
async function openList(permission, ...rows) {
  getAllMetadata.mockResolvedValueOnce(page(...rows));
  app = createApp({ history: createMemoryHistory() });
  app.model({
    namespace: "global",
    state: {
      language: "en-US",
      currentNamespaceId: namespaceId,
      platform: { rpcTypeEnums: [{ name: saved.rpcType }] },
      permissions: { button: [{ perms: `system:meta:${permission}` }] },
    },
  });
  app.model({ namespace: "loading", state: { effects: {} } });
  app.model({
    ...metadata,
    effects: { ...metadata.effects },
    reducers: { ...metadata.reducers },
  });
  app.start();
  renderWithProviders(<Metadata />, {
    store: app._store, // eslint-disable-line no-underscore-dangle
  });
  await screen.findByText(rows[0].path);
}

afterEach(() => {
  cleanup();
  app.unmodel("metadata");
  message.destroy();
  jest.resetAllMocks();
});

it("keeps the edited path in the form until the update succeeds on retry", async () => {
  await openList("edit", saved);
  const edited = { ...saved, path: "/orders/find" };
  const payload = { ...edited, namespaceId };
  findMetadata.mockResolvedValueOnce({ code: 200, data: { ...saved } });
  updateMetadata
    .mockResolvedValueOnce({ code: 500, message: "Metadata update rejected" })
    .mockResolvedValueOnce({ code: 200 });
  getAllMetadata.mockResolvedValueOnce(page(edited));

  const pathField = "SHENYU.META.PATH";
  const success = "SHENYU.COMMON.RESPONSE.UPDATE.SUCCESS";
  const save = () => fireEvent.click(screen.getByText("SHENYU.COMMON.SURE"));
  fireEvent.click(screen.getByText("SHENYU.SYSTEM.EDITOR"));
  const input = await screen.findByPlaceholderText(pathField);
  expect(findMetadata).toHaveBeenCalledWith({ id: saved.id, namespaceId });
  expect(input.value).toBe(saved.path);
  fireEvent.change(input, { target: { value: edited.path } });
  save();

  await screen.findByText("Metadata update rejected");
  expect(updateMetadata.mock.calls).toStrictEqual([[payload]]);
  expect(screen.queryByText(success)).toBeNull();
  expect(screen.getByPlaceholderText(pathField).value).toBe(edited.path);
  expect(getAllMetadata).toHaveBeenCalledTimes(1);
  expect(screen.getByText(saved.path)).toBeTruthy();
  expect(screen.queryByText(edited.path)).toBeNull();

  save();
  await screen.findByText(success);
  await screen.findByText(edited.path);
  expect(updateMetadata.mock.calls).toStrictEqual([[payload], [payload]]);
  expect(getAllMetadata).toHaveBeenCalledTimes(2);
  expect(getAllMetadata).toHaveBeenLastCalledWith({
    path: "",
    currentPage: 1,
    pageSize: 12,
    namespaceId,
  });
  expect(screen.queryByText(saved.path)).toBeNull();
  await waitFor(() =>
    expect(screen.queryByPlaceholderText(pathField)).toBeNull(),
  );
});

it("keeps the filtered row selected after a rejected delete and retries in the same namespace", async () => {
  const other = { ...saved, id: "metadata-2", path: "/inventory/get" };
  await openList("delete", other, saved);
  const payload = { list: [saved.id], namespaceId };
  getAllMetadata
    .mockResolvedValueOnce(page(saved))
    .mockResolvedValueOnce(page());
  deleteMetadata
    .mockResolvedValueOnce({ code: 500, message: "Metadata is in use" })
    .mockResolvedValueOnce({ code: 200 });

  const success = "SHENYU.COMMON.RESPONSE.DELETE.SUCCESS";
  const confirmDelete = () => {
    fireEvent.click(screen.getByText("SHENYU.SYSTEM.DELETEDATA"));
    fireEvent.click(screen.getByText("SHENYU.COMMON.SURE"));
  };
  const checkbox = () =>
    within(screen.getByText(saved.path).closest("tr")).getByRole("checkbox");
  const filter = screen.getByPlaceholderText("SHENYU.META.INPUTPATH");
  fireEvent.change(filter, { target: { value: "/orders" } });
  await waitFor(() => expect(screen.queryByText(other.path)).toBeNull());
  fireEvent.click(checkbox());
  confirmDelete();

  await screen.findByText("Metadata is in use");
  expect(deleteMetadata.mock.calls).toStrictEqual([[payload]]);
  expect(screen.queryByText(success)).toBeNull();
  expect(getAllMetadata).toHaveBeenCalledTimes(2);
  expect(filter.value).toBe("/orders");
  expect(checkbox().checked).toBe(true);

  confirmDelete();
  await screen.findByText(success);
  await screen.findByText("No Result");
  expect(deleteMetadata.mock.calls).toStrictEqual([[payload], [payload]]);
  expect(getAllMetadata).toHaveBeenCalledTimes(3);
  expect(getAllMetadata).toHaveBeenLastCalledWith({
    path: "/orders",
    currentPage: 1,
    pageSize: 12,
    namespaceId,
  });
  expect(screen.queryByText(saved.path)).toBeNull();
});
