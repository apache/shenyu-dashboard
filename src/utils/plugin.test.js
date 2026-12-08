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
import { getUpdateModal, updatePluginsEnabled } from "./plugin";

jest.mock("./AuthRoute", () => ({ refreshAuthMenus: jest.fn() }));
jest.mock("../routes/System/Plugin/AddModal", () => "AddModal");

it("updates the selected plugin switches and reloads the current page", () => {
  const dispatch = jest.fn();
  const fetchValue = { name: "divide", currentPage: 2, namespaceId: "ns-1" };

  updatePluginsEnabled({
    list: ["divide", "dubbo"],
    enabled: false,
    dispatch,
    fetchValue,
  });

  expect(dispatch).toHaveBeenCalledWith({
    type: "plugin/updateEn",
    payload: { list: ["divide", "dubbo"], enabled: false },
    fetchValue,
    callback: expect.any(Function),
  });
  expect(refreshAuthMenus).not.toHaveBeenCalled();
});

it("refreshes permissions after the switch update and runs the caller callback", () => {
  const dispatch = jest.fn();
  const callback = jest.fn();
  updatePluginsEnabled({
    list: ["divide"],
    enabled: true,
    dispatch,
    fetchValue: { currentPage: 1 },
    callback,
  });

  dispatch.mock.calls[0][0].callback();

  expect(callback).toHaveBeenCalledTimes(1);
  expect(refreshAuthMenus).toHaveBeenCalledWith({ dispatch });
});

it("still refreshes permissions when the caller passes no callback", () => {
  const dispatch = jest.fn();
  updatePluginsEnabled({
    list: ["divide"],
    enabled: true,
    dispatch,
    fetchValue: { currentPage: 1 },
  });

  dispatch.mock.calls[0][0].callback();

  expect(refreshAuthMenus).toHaveBeenCalledWith({ dispatch });
});

it("updates one plugin after loading its stored handle configuration", () => {
  const dispatch = jest.fn();
  const callback = jest.fn();
  const updatedCallback = jest.fn();
  const canceledCallback = jest.fn();
  const fetchValue = { name: "divide", currentPage: 1 };

  getUpdateModal({
    pluginId: "divide",
    dispatch,
    fetchValue,
    callback,
    updatedCallback,
    canceledCallback,
  });

  expect(dispatch.mock.calls[0][0]).toMatchObject({
    type: "plugin/fetchItem",
    payload: { id: "divide" },
  });

  dispatch.mock.calls[0][0].callback({
    id: "divide",
    name: "divide",
    role: "Proxy",
    enabled: true,
    sort: 1,
  });
  expect(dispatch.mock.calls[1][0]).toMatchObject({
    type: "plugin/fetchByPluginId",
    payload: { pluginId: "divide", type: "3" },
  });

  dispatch.mock.calls[1][0].callback({ handle: '{"timeout":0}' });
  const modal = callback.mock.calls[0][0];
  expect(modal.type).toBe("AddModal");
  expect(modal.props).toMatchObject({
    disabled: true,
    id: "divide",
    name: "divide",
    role: "Proxy",
    enabled: true,
    sort: 1,
    handle: '{"timeout":0}',
  });
  expect(modal.props.handleCancel).toBe(canceledCallback);

  modal.props.handleOk({
    name: "divide-updated",
    enabled: false,
    id: "divide",
    role: "Proxy",
    config: '{"timeout":1}',
    sort: 3,
    file: "upload.json",
  });

  expect(dispatch.mock.calls[2][0]).toMatchObject({
    type: "plugin/update",
    payload: {
      config: '{"timeout":1}',
      role: "Proxy",
      name: "divide-updated",
      enabled: false,
      id: "divide",
      sort: 3,
      file: "upload.json",
    },
    fetchValue,
  });

  dispatch.mock.calls[2][0].callback();

  expect(updatedCallback).toHaveBeenCalledWith({
    name: "divide-updated",
    enabled: false,
    id: "divide",
    role: "Proxy",
    config: '{"timeout":1}',
    sort: 3,
    file: "upload.json",
  });
  expect(refreshAuthMenus).toHaveBeenCalledWith({ dispatch });
});
