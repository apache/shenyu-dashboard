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

import React, {
  Component,
  forwardRef,
  Fragment,
  useRef,
  useImperativeHandle,
} from "react";
import Divider from "@douyinfe/semi-ui/lib/es/divider";
import Button from "@douyinfe/semi-ui/lib/es/button";
import { connect } from "react-redux";
import Modal from "../../../components/ui/Modal";
import PluginOrder, { hasAnchors, scopeFor } from "../PluginOrder";
import { orderFields } from "../../../utils/pluginOrder";
import Form from "../../../components/ui/Form";
import Switch from "../../../components/ui/Switch";
import Input from "../../../components/ui/Input";
import Select from "../../../components/ui/Select";
import InputNumber from "../../../components/ui/InputNumber";
import { getIntlContent } from "../../../utils/IntlUtils";
import { parseJsonObject } from "../../../utils/jsonObject";
import {
  getConfigFieldValue,
  serializePluginConfig,
} from "../../../utils/pluginConfig";
import { checkRulePattern } from "../../../utils/regExpRule";

const { Option } = Select;
const { TextArea } = Input;
const FormItem = Form.Item;
const ChooseFile = forwardRef(({ onChange, file, id }, ref) => {
  const inputRef = useRef(null);
  useImperativeHandle(ref, () => inputRef.current);
  const handleFileInput = (e) => {
    onChange(e.target.files[0]);
  };

  return (
    <>
      <Button
        onClick={() => {
          inputRef.current.click();
        }}
      >
        Upload
      </Button>{" "}
      {file?.name}
      <input
        ref={inputRef}
        type="file"
        onChange={handleFileInput}
        style={{ display: "none" }}
        id={id}
        aria-label={getIntlContent("SHENYU.MENU.PLUGIN.JAR")}
      />
    </>
  );
});
@connect(({ global }) => ({
  platform: global.platform,
}))
class AddModal extends Component {
  constructor(props) {
    super(props);
    this.scope = scopeFor(props, false);
    this.state = { anchored: hasAnchors(props), saveError: null };
  }

  componentDidMount() {
    const { form, config } = this.props;
    if (parseJsonObject(config).error) {
      form.validateFields(["config"]);
    }
  }

  handleSubmit = (e) => {
    const {
      form,
      handleOk,
      id = "",
      data,
      config: originalConfig,
    } = this.props;
    e.preventDefault();
    form.validateFieldsAndScroll((err, values) => {
      if (!err) {
        const { name, role, enabled, file } = values;
        // The raw field is only shown when the stored config is not a JSON
        // object; its validated text then replaces the stored value.
        const config =
          values.config === undefined
            ? serializePluginConfig({
                fields: data,
                values,
                config: originalConfig,
              })
            : values.config;
        handleOk(
          {
            name,
            role,
            enabled,
            config,
            id,
            ...orderFields(values, this.state.anchored),
            file,
          },
          (saveError) => this.setState({ saveError }),
        );
      }
    });
  };

  render() {
    let {
      handleCancel,
      form,
      config,
      name,
      enabled = true,
      role,
      id,
      data,
      file,
    } = this.props;
    let disable = id !== undefined;
    const { getFieldDecorator } = form;
    const formItemLayout = {
      labelCol: {
        sm: { span: 7 },
      },
      wrapperCol: {
        sm: { span: 17 },
      },
    };
    const { value: storedConfig, error: configError } = parseJsonObject(config);
    return (
      <Modal
        width={520}
        centered
        title={getIntlContent("SHENYU.PLUGIN")}
        visible
        okText={getIntlContent("SHENYU.COMMON.SURE")}
        cancelText={getIntlContent("SHENYU.COMMON.CALCEL")}
        onOk={this.handleSubmit}
        onCancel={handleCancel}
      >
        <Form onSubmit={this.handleSubmit} className="login-form">
          <FormItem label={getIntlContent("SHENYU.PLUGIN")} {...formItemLayout}>
            {getFieldDecorator("name", {
              rules: [
                {
                  required: true,
                  message: getIntlContent("SHENYU.PLUGIN.SELECT"),
                },
              ],
              initialValue: name,
            })(
              <Input
                allowClear
                placeholder={getIntlContent("SHENYU.PLUGIN.PLUGIN.NAME")}
                disabled={disable}
              />,
            )}
          </FormItem>
          {configError && (
            <FormItem
              label={getIntlContent("SHENYU.COMMON.SETTING")}
              {...formItemLayout}
            >
              {getFieldDecorator("config", {
                initialValue: config,
                rules: [
                  {
                    // Only a JSON object may replace the stored config; an
                    // emptied field would erase it.
                    validator: (rule, value, callback) => {
                      if (parseJsonObject(value).value === undefined) {
                        callback(
                          getIntlContent("SHENYU.PLUGIN.RULE.JSON.INVALID"),
                        );
                      } else {
                        callback();
                      }
                    },
                  },
                ],
              })(<TextArea rows={6} />)}
            </FormItem>
          )}
          {!configError && data && data.length > 0 && (
            <>
              <Divider>
                {name} {getIntlContent("SHENYU.COMMON.SETTING")}
              </Divider>
              {data.map((eachField, index) => {
                let fieldInitialValue = storedConfig
                  ? storedConfig[eachField.field]
                  : undefined;
                // Add prefixes to prevent naming conflicts
                let fieldName = `__${eachField.field}__`;
                let dataType = eachField.dataType;
                let required = "";
                let checkRule;
                const { value: extObj } = parseJsonObject(eachField.extObj);
                if (extObj) {
                  required = extObj.required === "0" ? "" : extObj.required;
                  fieldInitialValue = getConfigFieldValue(
                    storedConfig,
                    eachField.field,
                    extObj.defaultValue,
                  );
                  if (extObj.rule) {
                    checkRule = extObj.rule;
                  }
                }
                let rules = [];
                if (required) {
                  rules.push({
                    required: { required },
                    message: getIntlContent("SHENYU.COMMON.PLEASEINPUT"),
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
                if (dataType === 1) {
                  return (
                    <FormItem
                      label={eachField.label}
                      name={fieldName}
                      {...formItemLayout}
                      key={index}
                    >
                      {getFieldDecorator(fieldName, {
                        rules,
                        initialValue: fieldInitialValue,
                      })(
                        <InputNumber
                          precision={0}
                          placeholder={eachField.label}
                        />,
                      )}
                    </FormItem>
                  );
                } else if (dataType === 3 && eachField.dictOptions) {
                  return (
                    <FormItem
                      label={eachField.label}
                      name={fieldName}
                      {...formItemLayout}
                      key={index}
                    >
                      {getFieldDecorator(fieldName, {
                        rules,
                        initialValue: fieldInitialValue,
                      })(
                        <Select placeholder={eachField.label}>
                          {eachField.dictOptions.map((option) => {
                            return (
                              <Option
                                key={option.dictValue}
                                value={option.dictValue}
                              >
                                {option.dictName} ({eachField.label})
                              </Option>
                            );
                          })}
                        </Select>,
                      )}
                    </FormItem>
                  );
                } else {
                  return (
                    <FormItem
                      label={eachField.label}
                      name={fieldName}
                      {...formItemLayout}
                      key={index}
                    >
                      {getFieldDecorator(fieldName, {
                        rules,
                        initialValue: fieldInitialValue,
                      })(<Input allowClear placeholder={eachField.label} />)}
                    </FormItem>
                  );
                }
              })}
              <Divider />
            </>
          )}
          <FormItem
            label={getIntlContent("SHENYU.SYSTEM.ROLE")}
            {...formItemLayout}
          >
            {getFieldDecorator("role", {
              rules: [
                {
                  required: true,
                  message: getIntlContent("SHENYU.SYSTEM.INPUTROLE"),
                },
              ],
              initialValue: role,
            })(<Input allowClear maxLength={50} />)}
          </FormItem>
          <PluginOrder
            plugin={this.props}
            layout={formItemLayout}
            scope={this.scope}
            anchored={this.state.anchored}
            onMode={(anchored) => this.setState({ anchored, saveError: null })}
          />
          {this.state.saveError && (
            <div role="alert">{this.state.saveError}</div>
          )}

          <FormItem
            {...formItemLayout}
            label={getIntlContent("SHENYU.MENU.PLUGIN.JAR")}
          >
            {getFieldDecorator("file", {
              rules: [
                {
                  required: false,
                },
              ],
              initialValue: file,
              valuePropName: "file",
            })(<ChooseFile />)}
          </FormItem>

          <FormItem
            {...formItemLayout}
            label={getIntlContent("SHENYU.SYSTEM.STATUS")}
          >
            {getFieldDecorator("enabled", {
              initialValue: enabled,
              valuePropName: "checked",
            })(
              <Switch
                checkedChildren={getIntlContent("SHENYU.COMMON.OPEN")}
                unCheckedChildren={getIntlContent("SHENYU.COMMON.CLOSE")}
              />,
            )}
          </FormItem>
        </Form>
      </Modal>
    );
  }
}

export default Form.create()(AddModal);
