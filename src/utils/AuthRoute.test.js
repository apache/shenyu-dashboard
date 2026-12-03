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

import { Redirect, Route } from "../runtime/router";
import AuthRoute, {
  checkMenuAuth,
  getAuthMenus,
  getBaseRedirectPath,
  resetAuthMenuCache,
  refreshAuthMenus,
} from "./AuthRoute";

jest.mock("./IntlUtils", () => ({ getIntlContent: (key) => key }));

beforeEach(() => resetAuthMenuCache());
afterEach(() => resetAuthMenuCache());

it.each(["/", "/home", "/exception/403"])(
  "allows the public route %s without permissions",
  (path) => {
    expect(checkMenuAuth(path, {})).toBe(path);
  },
);

it("denies protected routes when permissions are missing or empty", () => {
  expect(checkMenuAuth("/system/user", undefined)).toBe(false);
  expect(checkMenuAuth("/system/user", { menu: [] })).toBe(false);
});

it("finds nested menu permissions without granting adjacent routes", () => {
  const permissions = {
    menu: [
      { url: "/system", children: [{ url: "/system/user", children: [] }] },
    ],
  };
  expect(checkMenuAuth("/system/user", permissions)).toBe("/system/user");
  expect(checkMenuAuth("/system/user-extra", permissions)).toBe(false);
});

it("matches a plugin instance against its normalized permission route", () => {
  const permissions = { menu: [{ url: "/plug/divide" }] };
  expect(checkMenuAuth("/plug/42/divide", permissions)).toBe("/plug/42/divide");
  expect(checkMenuAuth("/plug/42/dubbo", permissions)).toBe(false);
});

it("prefers Home over earlier authorized routes", () => {
  const routerData = {
    "/": {},
    "/plug/Mcp/mcpServer": {},
    "/home": {},
    "/system/user": {},
  };
  const permissions = {
    menu: [{ url: "/plug/mcpServer" }, { url: "/system/user" }],
  };

  expect(getBaseRedirectPath(routerData, permissions)).toBe("/home");
});

it("falls back to the first authorized route when Home is unavailable", () => {
  const routerData = {
    "/": {},
    "/system/user": {},
    "/system/role": {},
  };
  const permissions = {
    menu: [{ url: "/system/role" }],
  };

  expect(getBaseRedirectPath(routerData, permissions)).toBe("/system/role");
});

it("uses the new namespace's permissions even when a previous menu was cached", () => {
  const first = { menu: [{ url: "/system/user" }] };
  const second = { menu: [{ url: "/system/role" }] };
  expect(checkMenuAuth("/system/user", first)).toBe("/system/user");
  expect(checkMenuAuth("/system/user", second)).toBe(false);
  expect(checkMenuAuth("/system/role", second)).toBe("/system/role");
});

const sidebarPermissions = {
  menu: [
    { url: "/plug", meta: {}, children: [{ url: "/plug/divide", meta: {} }] },
    {
      url: "/system",
      meta: {},
      children: [
        { url: "/system/role", meta: {} },
        { url: "/system/manage", meta: {} },
      ],
    },
  ],
};

it("clears cached sidebar entries immediately when permissions are cleared", () => {
  const plugins = [];
  const tree = [];
  expect(
    getAuthMenus(plugins, tree, sidebarPermissions, true).length,
  ).toBeGreaterThan(0);
  expect(getAuthMenus(plugins, tree, { menu: [], button: [] }, true)).toEqual(
    [],
  );
});

it("rebuilds cached plugin entries when plugins finish loading or change namespace", () => {
  const tree = [];
  getAuthMenus([], tree, sidebarPermissions, true);
  const first = getAuthMenus(
    [{ name: "divide", role: "0", id: "plugin-A" }],
    tree,
    sidebarPermissions,
    true,
  );
  expect(first[0].children[0].children[0].id).toBe("plugin-A");
  const second = getAuthMenus(
    [{ name: "divide", role: "0", id: "plugin-B" }],
    tree,
    sidebarPermissions,
    true,
  );
  expect(second[0].children[0].children[0].id).toBe("plugin-B");
});

it("rebuilds cached sidebar entries when the resource menu tree changes", () => {
  const plugins = [];
  function treeFor(child) {
    return [
      {
        name: "system",
        url: "/system",
        meta: { title: "System" },
        children: [{ url: `/system/${child}`, meta: { title: child } }],
      },
    ];
  }
  const first = getAuthMenus(
    plugins,
    treeFor("role"),
    sidebarPermissions,
    true,
  );
  expect(first.find((menu) => menu.path === "/system").children[0].path).toBe(
    "/system/role",
  );
  const second = getAuthMenus(
    plugins,
    treeFor("manage"),
    sidebarPermissions,
    true,
  );
  expect(second.find((menu) => menu.path === "/system").children[0].path).toBe(
    "/system/manage",
  );
});

it("keeps locale-specific caches consistent after their permission source changes", () => {
  const plugins = [];
  const tree = [];
  window.localStorage.setItem("shenyu-dashboard.locale", "en-US");
  getAuthMenus(plugins, tree, sidebarPermissions, true);
  window.localStorage.setItem("shenyu-dashboard.locale", "zh-CN");
  const emptyPermissions = { menu: [] };
  expect(getAuthMenus(plugins, tree, emptyPermissions, true)).toEqual([]);
  window.localStorage.setItem("shenyu-dashboard.locale", "en-US");
  expect(getAuthMenus(plugins, tree, emptyPermissions, true)).toEqual([]);
  window.localStorage.removeItem("shenyu-dashboard.locale");
});

it("removes parent menus when none of their children are authorized", () => {
  const menuTree = [
    {
      name: "system",
      url: "/system",
      meta: { title: "System" },
      children: [{ url: "/system/role", meta: { title: "Role" } }],
    },
  ];
  const permissions = { menu: [{ url: "/system", meta: {} }] };

  expect(getAuthMenus([], menuTree, permissions, false)).toEqual([]);
});

// Regression test for issue #604: unauthorized routes must redirect instead
// of rendering a dead route (blank page).
const WrappedAuthRoute = AuthRoute.WrappedComponent;

function renderAuthRoute({ path, permissions, redirectPath }) {
  resetAuthMenuCache();
  const instance = new WrappedAuthRoute({
    loading: false,
    path,
    component: () => null,
    global: { permissions },
    redirectPath,
    location: { pathname: path },
  });
  return instance.render();
}

it("redirects an unauthenticated root before mounting protected layout children", () => {
  window.sessionStorage.removeItem("token");
  const dispatch = jest.fn();
  const instance = new WrappedAuthRoute({
    loading: false,
    path: "/",
    component: () => null,
    global: { permissions: {} },
    redirectPath: "/user/login",
    location: { pathname: "/config/metadata" },
    dispatch,
  });
  const rendered = instance.render();
  expect(rendered.type).toBe(Redirect);
  expect(rendered.props.to).toBe("/user/login");
  instance.componentDidMount();
  expect(dispatch).not.toHaveBeenCalled();
});

it("redirects to the redirect path when permissions are denied", () => {
  const redirectPath = "/exception/403";
  const rendered = renderAuthRoute({
    path: "/system/role",
    permissions: { menu: [{ url: "/system/user" }] },
    redirectPath,
  });
  expect(rendered.type).toBe(Redirect);
  expect(rendered.props.to).toBe(redirectPath);
});

it("renders the route when permissions are granted", () => {
  const rendered = renderAuthRoute({
    path: "/system/role",
    permissions: { menu: [{ url: "/system/role" }] },
    redirectPath: "/exception/403",
  });
  expect(rendered.type).toBe(Route);
  expect(rendered.props.path).toBe("/system/role");
});

it.each([false, true])(
  "uses the foreground loader only when permissions were cleared: %p",
  (permissionsCleared) => {
    const dispatch = jest.fn();
    refreshAuthMenus({ dispatch, permissionsCleared });
    const request = dispatch.mock.calls[0][0];
    expect(request.type).toBe(
      permissionsCleared
        ? "global/fetchPermission"
        : "global/refreshPermission",
    );
    request.payload.callback();
    const plugins = dispatch.mock.calls[1][0];
    expect(plugins.type).toBe("global/fetchPlugins");
    plugins.payload.callback();
    expect(dispatch).toHaveBeenLastCalledWith({
      type: "resource/fetchMenuTree",
    });
  },
);
