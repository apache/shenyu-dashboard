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

import React, { Component } from "react";
import Button from "@douyinfe/semi-ui/lib/es/button";
import Popconfirm from "@douyinfe/semi-ui/lib/es/popconfirm";
import Tooltip from "@douyinfe/semi-ui/lib/es/tooltip";
import Form from "../../../components/ui/Form";
import Input from "../../../components/ui/Input";
import Select from "../../../components/ui/Select";
import styles from "./CommonRuleHandle.module.less";
import { getIntlContent } from "../../../utils/IntlUtils";
import { checkRulePattern } from "../../../utils/regExpRule";

const FormItem = Form.Item;
const { Option } = Select;

export const isValidHandleJSON = (handleType, value) => {
  if (handleType !== "2") {
    return true;
  }

  if (typeof value !== "string") {
    return false;
  }

  try {
    const parsed = JSON.parse(value);
    return parsed !== null && parsed.constructor === Object;
  } catch (e) {
    return false;
  }
};

export const validateHandleJSON = (
  handleType,
  value,
  callback,
  invalidMessage,
) => {
  callback(isValidHandleJSON(handleType, value) ? undefined : invalidMessage);
};

export default class CommonRuleHandle extends Component {
  render() {
    const {
      pluginHandleList,
      multiRuleHandle,
      onAddPluginHandle,
      onDeletePluginHandle,
      form,
    } = this.props;
    const { getFieldDecorator, getFieldValue } = form;
    const initialHandleType = pluginHandleList.length ? "1" : "2";
    const handleType = getFieldValue("handleType") ?? initialHandleType;
    return (
      <FormItem
        required={true}
        label={getIntlContent("SHENYU.COMMON.DEAL.CUSTOM")}
      >
        <FormItem style={{ display: "none" }}>
          {getFieldDecorator("handleType", {
            initialValue: initialHandleType,
          })(<Input allowClear />)}
        </FormItem>
        <div
          className={styles["handle-wrap"]}
          style={{ display: handleType === "1" ? "flex" : "none" }}
        >
          {pluginHandleList.map((handleList, index) => {
            return (
              <div key={index} className={styles["handle-group"]}>
                <ul className={styles["handle-fields"]}>
                  {handleList.map((item) => {
                    let required = item.required === "1";
                    let defaultValue =
                      item.value === 0 || item.value === false
                        ? item.value
                        : item.value || item.defaultValue;
                    let placeholder = item.placeholder || item.label;
                    let checkRule = item.checkRule;
                    let fieldName = item.field + index;
                    let rules = [];
                    if (required) {
                      rules.push({
                        required: { required },
                        message:
                          getIntlContent("SHENYU.COMMON.PLEASEINPUT") +
                          item.label,
                      });
                    }
                    const checkPattern = checkRulePattern(checkRule);
                    if (checkPattern) {
                      rules.push({
                        pattern: checkPattern,
                        message: `${getIntlContent(
                          "SHENYU.PLUGIN.RULE.INVALID",
                        )}:(${checkRule})`,
                      });
                    }
                    if (item.dataType === 3 && item.dictOptions) {
                      return (
                        <li key={fieldName}>
                          <Tooltip content={placeholder}>
                            <div>
                              <FormItem
                                label={item.label}
                                required={required}
                                style={{ margin: 0 }}
                              >
                                {getFieldDecorator(fieldName, {
                                  rules,
                                  initialValue:
                                    defaultValue === true
                                      ? "true"
                                      : defaultValue === false
                                        ? "false"
                                        : defaultValue,
                                })(
                                  <Select
                                    placeholder={placeholder}
                                    aria-label={item.label}
                                  >
                                    {item.dictOptions.map((option) => {
                                      const optionValue =
                                        option.dictValue === true
                                          ? "true"
                                          : option.dictValue === false
                                            ? "false"
                                            : option.dictValue;
                                      return (
                                        <Option
                                          key={optionValue}
                                          value={optionValue}
                                        >
                                          {option.dictName}
                                        </Option>
                                      );
                                    })}
                                  </Select>,
                                )}
                              </FormItem>
                            </div>
                          </Tooltip>
                        </li>
                      );
                    } else {
                      return (
                        <li key={fieldName}>
                          <Tooltip content={placeholder}>
                            <div>
                              <FormItem
                                label={item.label}
                                required={required}
                                style={{ margin: 0 }}
                              >
                                {getFieldDecorator(fieldName, {
                                  rules,
                                  initialValue: defaultValue,
                                })(
                                  <Input
                                    allowClear
                                    aria-label={item.label}
                                    placeholder={placeholder}
                                    key={fieldName}
                                  />,
                                )}
                              </FormItem>
                            </div>
                          </Tooltip>
                        </li>
                      );
                    }
                  })}
                </ul>
                {multiRuleHandle && (
                  <div className={styles["group-actions"]}>
                    <Popconfirm
                      title={getIntlContent("SHENYU.COMMON.DELETE")}
                      position="bottom"
                      onCancel={(e) => {
                        e?.stopPropagation();
                      }}
                      onConfirm={(e) => {
                        e?.stopPropagation();
                        onDeletePluginHandle(index);
                      }}
                      okText={getIntlContent("SHENYU.COMMON.SURE")}
                      cancelText={getIntlContent("SHENYU.COMMON.CALCEL")}
                    >
                      <Button type="danger" htmlType="button">
                        {getIntlContent("SHENYU.COMMON.DELETE.NAME")}
                      </Button>
                    </Popconfirm>
                  </div>
                )}
              </div>
            );
          })}
          {multiRuleHandle && (
            <div>
              <Button
                onClick={onAddPluginHandle}
                type="primary"
                htmlType="button"
              >
                {getIntlContent("SHENYU.COMMON.ADD")}
              </Button>
            </div>
          )}
        </div>
        <FormItem
          style={{
            display: handleType === "2" ? "block" : "none",
          }}
        >
          {getFieldDecorator("handleJSON", {
            rules: [
              {
                validator(rule, value, callback) {
                  validateHandleJSON(
                    getFieldValue("handleType") ?? initialHandleType,
                    value,
                    callback,
                    getIntlContent("SHENYU.PLUGIN.RULE.JSON.INVALID"),
                  );
                },
              },
            ],
          })(<Input.TextArea />)}
        </FormItem>
      </FormItem>
    );
  }
}
