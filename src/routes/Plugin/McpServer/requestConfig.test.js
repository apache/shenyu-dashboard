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

import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { message } from "../../../components/ui/feedback";
import JsonEditModal from "./JsonEditModal";
import ToolsModal from "./ToolsModal";

jest.mock("react-redux", () => ({ connect: () => (Component) => Component }));
jest.mock("@microlink/react-json-view", () => () => null);
jest.mock("../../../utils/IntlUtils", () => ({ getIntlContent: (key) => key }));
jest.mock("../../../components/ui/feedback", () => ({
  message: { error: jest.fn() },
}));

const tool = { name: "getOrder", description: "Order lookup" };
const config = '{ "method": "GET", "retries": 0 }';
const brokenConfig = config.slice(0, -1);

function openJsonEditor(mode, onSave) {
  if (mode === "tools") {
    render(<ToolsModal {...tool} handleOk={onSave} />);
    fireEvent.click(screen.getByLabelText("SHENYU.MCP.TOOLS.ADD.MODE.JSON"));
    return screen.getByPlaceholderText("SHENYU.MCP.TOOLS.ADD.JSON.PLACEHOLDER");
  }
  render(<JsonEditModal visible data={tool} onOk={onSave} />);
  if (mode === "unified") {
    fireEvent.click(screen.getByLabelText("SHENYU.MCP.JSON.EDIT.MODE.UNIFIED"));
  }
  return screen.getByPlaceholderText(
    "SHENYU.MCP.JSON.EDIT.UNIFIED.PLACEHOLDER",
  );
}

it.each(["separate", "unified", "tools"])(
  "blocks malformed requestConfig and saves the repaired string in %s mode",
  (mode) => {
    const onSave = jest.fn();
    const input = openJsonEditor(mode, onSave);
    const save = screen.getByRole("button", { name: "SHENYU.COMMON.SURE" });
    const draft = JSON.stringify({ ...tool, requestConfig: brokenConfig });
    fireEvent.change(input, { target: { value: draft } });
    fireEvent.click(save);
    expect(onSave).not.toHaveBeenCalled();
    expect(message.error).toHaveBeenCalledWith(
      "SHENYU.MCP.JSON.EDIT.REQUESTCONFIG.ERROR",
    );
    expect(input.value).toBe(draft);

    fireEvent.change(input, {
      target: { value: JSON.stringify({ ...tool, requestConfig: config }) },
    });
    fireEvent.click(save);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(JSON.parse(onSave.mock.calls[0][0].handle).requestConfig).toBe(
      config,
    );
  },
);

it("keeps a malformed stored requestConfig available for repair in the tool editor", () => {
  const handleOk = jest.fn();
  const handle = {
    parameters: [{ name: "orderId", type: "string", required: false }],
    description: "Saved description",
    requestConfig: brokenConfig,
  };
  render(
    <ToolsModal
      {...tool}
      handle={JSON.stringify(handle)}
      handleOk={handleOk}
    />,
  );
  const input = screen.getByPlaceholderText(
    "SHENYU.MCP.TOOLS.ADD.JSON.PLACEHOLDER",
  );
  const draft = JSON.parse(input.value);
  expect(draft).toMatchObject(handle);
  fireEvent.click(screen.getByLabelText("SHENYU.MCP.TOOLS.ADD.MODE.FORM"));
  expect(JSON.parse(input.value)).toEqual(draft);
  expect(handleOk).not.toHaveBeenCalled();

  const requestConfig = { timeout: 0, enabled: false };
  fireEvent.change(input, {
    target: { value: JSON.stringify({ ...draft, requestConfig }) },
  });
  fireEvent.click(screen.getByRole("button", { name: "SHENYU.COMMON.SURE" }));
  expect(JSON.parse(handleOk.mock.calls[0][0].handle)).toEqual({
    ...handle,
    requestConfig,
  });
});
