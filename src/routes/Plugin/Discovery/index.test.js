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

import ConnectedDiscoveryProxy from "./index";

jest.mock("./ProxySelectorModal", () => () => null);
jest.mock("./DiscoveryCard", () => () => null);
jest.mock(
  "../../../utils/AuthButton",
  () =>
    ({ children }) =>
      children,
);
jest.mock("../../../utils/IntlUtils", () => ({
  getCurrentLocale: jest.fn(),
  getIntlContent: (key) => key,
}));
jest.mock("../../System/NamespacePlugin/AddModal", () => () => null);
jest.mock("../../../utils/AuthRoute", () => ({
  refreshAuthMenus: jest.fn(),
}));

const DiscoveryProxy = ConnectedDiscoveryProxy.WrappedComponent;

function tcpPage() {
  const component = new DiscoveryProxy({
    currentNamespaceId: "ns-1",
    plugins: [{ name: "tcp", id: "binding-1", pluginId: "42", enabled: true }],
    dispatch: jest.fn(),
  });
  component.setState = (update) => {
    component.state = { ...component.state, ...update };
  };
  component.syncPluginEnabled(component.props.plugins);
  return component;
}

it("toggles TCP for the current namespace using the template ID", () => {
  const component = tcpPage();
  component.togglePluginStatus();
  const action = component.props.dispatch.mock.calls[0][0];
  expect(action).toMatchObject({
    type: "namespacePlugin/updateEnByNamespace",
    payload: { list: ["42"], namespaceId: "ns-1", enabled: false },
  });
  expect(component.state.isPluginEnabled).toBe(true);
  action.callback();
  expect(component.state.isPluginEnabled).toBe(false);
});

it("loads and saves the TCP namespace binding when editing", () => {
  const component = tcpPage();
  const { dispatch, plugins } = component.props;
  component.editClick();
  const fetch = dispatch.mock.calls[0][0];
  expect(fetch).toMatchObject({
    type: "namespacePlugin/fetchItem",
    payload: { id: "binding-1", namespaceId: "ns-1" },
  });
  fetch.callback(plugins[0]);
  const fields = dispatch.mock.calls[1][0];
  expect(fields).toMatchObject({
    type: "namespacePlugin/fetchByPluginId",
    payload: { pluginId: "42", type: "3" },
  });
  fields.callback({});
  component.state.popup.props.handleOk({
    name: "tcp",
    enabled: false,
    config: "{}",
  });
  expect(dispatch.mock.calls[2][0]).toMatchObject({
    type: "namespacePlugin/update",
    payload: {
      id: "binding-1",
      namespaceId: "ns-1",
      pluginId: "42",
      enabled: false,
    },
  });
});

it("ignores TCP responses from the previous namespace", () => {
  const component = tcpPage();
  component.togglePluginStatus();
  component.editClick();
  const { dispatch, plugins } = component.props;
  const [toggle, fetch] = dispatch.mock.calls.map(([action]) => action);
  component.props = { ...component.props, currentNamespaceId: "ns-2" };
  toggle.callback();
  fetch.callback(plugins[0]);
  dispatch.mock.calls[2][0].callback({});
  expect(component.state.isPluginEnabled).toBe(true);
  expect(component.state.popup).toBe("");
});

it("includes the active namespace when refreshing after delete", () => {
  const dispatch = jest.fn();
  const component = new DiscoveryProxy({
    currentNamespaceId: "namespace-1",
    currentPage: 3,
    totalPage: 49,
    pageSize: 20,
    dispatch,
  });

  component.handleDelete("selector-1");

  expect(dispatch).toHaveBeenCalledWith({
    type: "discovery/delete",
    payload: {
      list: ["selector-1"],
    },
    fetchValue: {
      currentPage: 3,
      pageSize: 20,
      name: "",
      namespaceId: "namespace-1",
    },
  });
});

it("reloads the first TCP page when deleting the seventh selector", () => {
  const dispatch = jest.fn();
  const component = new DiscoveryProxy({
    dispatch,
    currentNamespaceId: "namespace-1",
    currentPage: 2,
    pageSize: 6,
    totalPage: 7,
  });
  component.onPageChange(2, 6);
  component.handleDelete("selector-7");
  expect(dispatch).toHaveBeenLastCalledWith({
    type: "discovery/delete",
    payload: { list: ["selector-7"] },
    fetchValue: {
      currentPage: 1,
      pageSize: 6,
      name: "",
      namespaceId: "namespace-1",
    },
  });
});

it("reloads the submitted name after delete even if the search input has changed", () => {
  const dispatch = jest.fn();
  const component = new DiscoveryProxy({
    dispatch,
    currentNamespaceId: "namespace-1",
    currentPage: 1,
    pageSize: 6,
    totalPage: 1,
  });
  component.state.searchKey = "orders";
  component.searchSelector();
  component.state.searchKey = "billing";
  component.handleDelete("selector-1");

  expect(dispatch).toHaveBeenLastCalledWith({
    type: "discovery/delete",
    payload: { list: ["selector-1"] },
    fetchValue: {
      currentPage: 1,
      pageSize: 6,
      name: "orders",
      namespaceId: "namespace-1",
    },
  });
});

it("includes the active namespace when refreshing after add", () => {
  const dispatch = jest.fn();
  const component = new DiscoveryProxy({
    currentNamespaceId: "namespace-1",
    currentPage: 2,
    pageSize: 12,
    dispatch,
    plugins: [{ name: "tcp", id: "plugin-1" }],
    typeEnums: [],
  });
  component.setState = (update) => {
    component.state = { ...component.state, ...update };
  };

  component.addSelector({ id: "registry-1", type: "nacos" }, "nacos");
  component.state.popup.props.handleOk({
    name: "selector",
    forwardPort: 9000,
    props: {},
    listenerNode: "",
    handler: {},
    discoveryProps: "{}",
    serverList: "",
    selectedDiscoveryType: "nacos",
    upstreams: [],
  });

  const addAction = dispatch.mock.calls[0][0];
  expect(addAction.payload.discovery).toMatchObject({
    id: "registry-1",
    discoveryType: "nacos",
  });
  expect(addAction.fetchValue).toEqual({
    currentPage: 2,
    pageSize: 12,
    namespaceId: "namespace-1",
  });
});

it("starts a new proxy search on page one", () => {
  const dispatch = jest.fn();
  const c = new DiscoveryProxy({
    dispatch,
    currentPage: 3,
    pageSize: 20,
    currentNamespaceId: "ns",
  });
  c.state.searchKey = "needle";
  c.searchSelector();
  expect(dispatch).toHaveBeenCalledWith({
    type: "discovery/fetchProxySelectors",
    payload: {
      currentPage: 1,
      pageSize: 20,
      name: "needle",
      namespaceId: "ns",
    },
  });
});

it.each([
  [{ id: "registry", type: "nacos" }, "registry"],
  [null, ""],
])(
  "saves only the configuration selected for the active namespace",
  (config, id) => {
    const dispatch = jest.fn();
    const component = new DiscoveryProxy({
      dispatch,
      currentNamespaceId: "ns",
    });
    component.setState = (update) => {
      component.state = { ...component.state, ...update };
    };
    component.addConfiguration(config, "nacos");
    const editor = component.state.popup.props;
    expect(editor.data.type).toBe("nacos");
    expect(editor.isSetConfig).toBe(Boolean(config));
    editor.handleOk({ name: "test", discoveryType: "nacos" });
    expect(dispatch.mock.calls[0][0].payload).toMatchObject({
      level: 1,
      pluginName: "tcp",
      namespaceId: "ns",
      type: "nacos",
      id,
    });
  },
);

it("opens a blank TCP add form after editing a selector in another namespace", () => {
  const selector = {
    id: "old-selector",
    name: "old name",
    forwardPort: 9000,
    discovery: { type: "local", serverList: "" },
    discoveryUpstreams: [
      { id: "old-upstream", url: "old.example:8123", props: "{}" },
    ],
  };
  const component = new DiscoveryProxy({
    currentNamespaceId: "old",
    plugins: [{ name: "tcp", id: "tcp-binding", pluginId: "42" }],
    proxySelectorList: [selector],
    dispatch: jest.fn(),
  });
  component.setState = (update) => {
    component.state = { ...component.state, ...update };
  };
  component.updateSelector(selector.id);
  expect(component.state.popup.props.pluginId).toBe("42");
  expect(component.state.popup.props.data.name).toBe("old name");
  const prevProps = component.props;
  component.props = { ...prevProps, currentNamespaceId: "new" };
  component.componentDidUpdate(prevProps);
  expect(component.state.popup).toBe("");
  component.addSelector(null, "local");
  expect(component.state.popup.props).toMatchObject({
    pluginId: "42",
    isAdd: true,
    data: { name: "", forwardPort: "" },
    recordCount: 0,
    discoveryUpstreams: [],
  });
});
