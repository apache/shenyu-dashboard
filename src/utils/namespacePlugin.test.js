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

import { refreshAuthMenus } from "./AuthRoute";
import {
  getUpdateModal,
  updateNamespacePluginsEnabled,
  updateNamespacePluginsEnabledByNamespace,
} from "./namespacePlugin";

jest.mock("./AuthRoute", () => ({ refreshAuthMenus: jest.fn() }));
jest.mock("../routes/System/NamespacePlugin/AddModal", () => "AddModal");

it("disables the selected namespace plugins and reloads the current page", () => {
  const dispatch = jest.fn();
  const fetchValue = { name: "divide", currentPage: 2, namespaceId: "ns-1" };

  updateNamespacePluginsEnabled({
    list: ["divide", "dubbo"],
    enabled: false,
    namespaceId: "ns-1",
    dispatch,
    fetchValue,
  });

  expect(dispatch).toHaveBeenCalledWith({
    type: "namespacePlugin/updateEn",
    payload: {
      list: ["divide", "dubbo"],
      enabled: false,
      namespaceId: "ns-1",
    },
    fetchValue,
    callback: expect.any(Function),
  });
  expect(refreshAuthMenus).not.toHaveBeenCalled();
});

it("refreshes permissions after the enable update and runs the caller callback", () => {
  const dispatch = jest.fn();
  const callback = jest.fn();
  updateNamespacePluginsEnabled({
    list: ["divide"],
    enabled: true,
    namespaceId: "ns-1",
    dispatch,
    fetchValue: { currentPage: 1, namespaceId: "ns-1" },
    callback,
  });

  dispatch.mock.calls[0][0].callback();

  expect(callback).toHaveBeenCalledTimes(1);
  expect(refreshAuthMenus).toHaveBeenCalledWith({ dispatch });
});

it("still refreshes permissions when the caller passes no callback", () => {
  const dispatch = jest.fn();
  updateNamespacePluginsEnabledByNamespace({
    list: ["divide"],
    enabled: false,
    namespaceId: "ns-1",
    dispatch,
    fetchValue: { currentPage: 1, namespaceId: "ns-1" },
  });

  expect(dispatch.mock.calls[0][0]).toMatchObject({
    type: "namespacePlugin/updateEnByNamespace",
    payload: {
      list: ["divide"],
      enabled: false,
      namespaceId: "ns-1",
    },
  });

  dispatch.mock.calls[0][0].callback();

  expect(refreshAuthMenus).toHaveBeenCalledWith({ dispatch });
});

it("updates one namespace plugin after loading its stored handle configuration", () => {
  const dispatch = jest.fn();
  const callback = jest.fn();
  const updatedCallback = jest.fn();
  const canceledCallback = jest.fn();
  const fetchValue = { name: "divide", currentPage: 1, namespaceId: "ns-1" };

  getUpdateModal({
    id: "row-1",
    namespaceId: "ns-1",
    dispatch,
    fetchValue,
    callback,
    updatedCallback,
    canceledCallback,
  });

  expect(dispatch.mock.calls[0][0]).toMatchObject({
    type: "namespacePlugin/fetchItem",
    payload: { id: "row-1", namespaceId: "ns-1" },
  });

  dispatch.mock.calls[0][0].callback({
    id: "row-1",
    pluginId: "divide",
    name: "divide",
    enabled: true,
    sort: 1,
  });
  expect(dispatch.mock.calls[1][0]).toMatchObject({
    type: "namespacePlugin/fetchByPluginId",
    payload: { pluginId: "divide", type: "3" },
  });

  dispatch.mock.calls[1][0].callback({ handle: '{"timeout":0}' });
  const modal = callback.mock.calls[0][0];
  expect(modal.type).toBe("AddModal");
  expect(modal.props).toMatchObject({
    disabled: true,
    id: "row-1",
    pluginId: "divide",
    name: "divide",
    enabled: true,
    sort: 1,
    handle: '{"timeout":0}',
  });
  expect(modal.props.handleCancel).toBe(canceledCallback);

  modal.props.handleOk({
    enabled: false,
    name: "divide-updated",
    config: '{"timeout":1}',
    sort: 3,
  });

  expect(dispatch.mock.calls[2][0]).toMatchObject({
    type: "namespacePlugin/update",
    payload: {
      config: '{"timeout":1}',
      id: "row-1",
      pluginId: "divide",
      enabled: false,
      namespaceId: "ns-1",
      sort: 3,
      name: "divide-updated",
    },
    fetchValue,
  });

  dispatch.mock.calls[2][0].callback();

  expect(updatedCallback).toHaveBeenCalledWith({
    enabled: false,
    name: "divide-updated",
    config: '{"timeout":1}',
    sort: 3,
  });
  expect(refreshAuthMenus).toHaveBeenCalledWith({ dispatch });
});
