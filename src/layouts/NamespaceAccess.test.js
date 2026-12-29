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
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { renderWithProviders } from "../../tests/renderWithProviders";
import globalModel from "../models/global";
import createApp from "../runtime/createApp";
import { Route } from "../runtime/router";
import {
  getPluginsByNamespace,
  getUserPermissionByNamespace,
} from "../services/api";
import { resetAuthMenuCache } from "../utils/AuthRoute";
import BasicLayout from "./BasicLayout";

jest.mock("../components/_utils/utils", () => ({
  defaultNamespaceId: "default",
}));
jest.mock("../utils/IntlUtils", () => ({
  getCurrentLocale: jest.fn(),
  getIntlContent: (key) => key,
}));
jest.mock("../services/api", () => ({
  checkUserPassword: jest.fn().mockResolvedValue({ code: 200 }),
  queryPlatform: jest.fn().mockResolvedValue({ code: 200, data: {} }),
  getNamespaceList: jest.fn().mockResolvedValue({
    code: 200,
    data: [
      { namespaceId: "default", name: "Default" },
      { namespaceId: "west", name: "West" },
      { namespaceId: "east", name: "East" },
    ],
  }),
  getPluginsByNamespace: jest.fn(),
  getUserPermissionByNamespace: jest.fn(),
}));

const admin = {
  menu: [
    { url: "/system", meta: {}, children: [{ url: "/system/role", meta: {} }] },
  ],
  button: [{ perms: "system:manager:exportConfig" }],
};
const reader = {
  menu: [
    {
      url: "/config",
      meta: {},
      children: [{ url: "/config/registry", meta: {} }],
    },
  ],
  button: [],
};
const pluginPage = (name) => ({
  code: 200,
  data: { dataList: [{ name, role: "0" }] },
});
const grants = ({ menu, button }) => ({
  code: 200,
  data: { menu, currentAuth: button },
});

let app;
function renderLayout(permissions, route = "/home") {
  sessionStorage.setItem("token", "test-token");
  getPluginsByNamespace.mockResolvedValueOnce(pluginPage("divide"));
  app = createApp({ history: createMemoryHistory() });
  app.model({
    ...globalModel,
    state: { ...globalModel.state, permissions },
    effects: { ...globalModel.effects },
    reducers: { ...globalModel.reducers },
  });
  app.model({ namespace: "loading", state: { effects: {} } });
  app.model({ namespace: "resource", state: { menuTree: [] } });
  app.start();
  const store = app._store; // eslint-disable-line no-underscore-dangle
  const roles = jest.fn(() => <h1>Roles</h1>);
  const routerData = {
    "/home": { component: () => <h1>Home</h1> },
    "/system/role": { component: roles },
    "/exception/403": { component: () => <h1>Forbidden</h1> },
  };
  renderWithProviders(
    <Route
      path="/"
      render={(props) => <BasicLayout {...props} routerData={routerData} />}
    />,
    { store, route },
  );
  return { store, roles };
}

afterEach(() => {
  app.unmodel("global");
  sessionStorage.removeItem("token");
  sessionStorage.removeItem("currentNamespaceId");
  resetAuthMenuCache();
});

async function selectNamespace(name, namespaceId) {
  fireEvent.click(
    screen.getByRole("combobox", { name: "SHENYU.SYSTEM.NAMESPACE" }),
  );
  const option = await screen.findByRole("option", { name });
  await act(async () => {
    fireEvent.click(option);
    fireEvent.animationEnd(option.closest("[x-placement]"));
  });
  expect(sessionStorage.getItem("currentNamespaceId")).toBe(namespaceId);
  expect(getPluginsByNamespace).toHaveBeenLastCalledWith(
    expect.objectContaining({ namespaceId }),
  );
  expect(getUserPermissionByNamespace).toHaveBeenLastCalledWith({
    namespaceId,
    token: "test-token",
  });
}

it("keeps the latest namespace's plugins and access when earlier requests finish last", async () => {
  const { store } = renderLayout(admin);
  const westPlugins = Promise.withResolvers();
  const westPermissions = Promise.withResolvers();
  getPluginsByNamespace
    .mockReturnValueOnce(westPlugins.promise)
    .mockResolvedValueOnce(pluginPage("dubbo"));
  getUserPermissionByNamespace
    .mockReturnValueOnce(westPermissions.promise)
    .mockResolvedValueOnce(grants(reader));
  const pluginNames = () =>
    store.getState().global.plugins.map(({ name }) => name);
  const system = "SHENYU.MENU.SYSTEM.MANAGMENT";
  const config = "SHENYU.MENU.CONFIG.MANAGMENT";
  const transfer = "SHENYU.COMMON.IMPORT_EXPORT";
  await waitFor(() => expect(pluginNames()).toEqual(["divide"]));
  expect(screen.getByText(system)).toBeTruthy();
  expect(screen.getByText(transfer)).toBeTruthy();

  await selectNamespace(/West \(west\)$/, "west");
  expect(pluginNames()).toEqual([]);
  expect(screen.queryByText(system)).toBeNull();
  expect(screen.queryByText(transfer)).toBeNull();

  await selectNamespace(/East \(east\)$/, "east");
  expect(screen.getByText(config)).toBeTruthy();
  expect(screen.queryByText(transfer)).toBeNull();
  expect(pluginNames()).toEqual(["dubbo"]);

  await act(async () => {
    westPlugins.resolve(pluginPage("springCloud"));
    westPermissions.resolve(grants(admin));
  });
  expect(pluginNames()).toEqual(["dubbo"]);
  expect(screen.getByText(config)).toBeTruthy();
  expect(screen.queryByText(system)).toBeNull();
  expect(screen.queryByText(transfer)).toBeNull();
});

it("redirects a direct visit without mounting the restricted page", async () => {
  const { roles } = renderLayout(reader, "/system/role");
  expect(
    await screen.findByRole("heading", { name: "Forbidden" }),
  ).toBeTruthy();
  expect(roles).not.toHaveBeenCalled();
});

it("opens the same URL when the role page is permitted", async () => {
  renderLayout(admin, "/system/role");
  expect(await screen.findByRole("heading", { name: "Roles" })).toBeTruthy();
});
