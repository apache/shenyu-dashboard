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
import Col from "@douyinfe/semi-ui/lib/es/grid/col";
import DatePicker from "@douyinfe/semi-ui/lib/es/datePicker";
import Row from "@douyinfe/semi-ui/lib/es/grid/row";
import TimePicker from "@douyinfe/semi-ui/lib/es/timePicker";
import { connect } from "react-redux";
import Form from "../../../components/ui/Form";
import Input from "../../../components/ui/Input";
import Modal from "../../../components/ui/Modal";
import Select from "../../../components/ui/Select";
import Switch from "../../../components/ui/Switch";
import { message } from "../../../components/ui/feedback";
import {
  MatchingConditionCatalog,
  ConditionSourceSelect,
  ConditionNameField,
  ConditionTextValue,
  ConditionOperatorSelect,
  changeCondition,
  conditionErrorsFor,
  ConditionErrors,
} from "./MatchingConditionChoices";
import styles from "../index.module.less";
import { getIntlContent } from "../../../utils/IntlUtils";
import CommonRuleHandle from "./CommonRuleHandle";
import ComposeRuleHandle from "./ComposeRuleHandle";
import PluginRuleHandle from "../PluginRuleHandle";
import CanaryRuleHandle from "../PluginRuleHandle/CanaryRuleHandle";
import { mergeDivideHandle } from "../../../utils/canary";
import RuleCopy from "./RuleCopy";
import ImportConditionsModal from "./ImportConditionsModal";
import { mergeConditions } from "../../../utils/conditionDraft";
import {
  formatDate,
  formatDateString,
  formatTime,
  formatTimeString,
} from "../../../utils/utils";

const FormItem = Form.Item;
const { Option } = Select;

@connect(({ pluginHandle, shenyuDict, global }) => ({
  pluginHandle,
  shenyuDict,
  currentNamespaceId: global.currentNamespaceId,
}))
class AddModal extends Component {
  constructor(props) {
    super(props);

    const customPluginNames = Object.keys(PluginRuleHandle);
    this.state = {
      customRulePage: customPluginNames.includes(props.pluginName),

      importVisible: false,

      visible: false,
    };

    this.initRuleCondition(props);
  }

  componentDidMount() {
    const {
      dispatch,
      pluginId,
      handle,
      multiRuleHandle,
      form: { setFieldsValue },
      currentNamespaceId,
    } = this.props;
    this.initDics();
    let type = 2;
    dispatch({
      type: "pluginHandle/fetchByPluginId",
      payload: {
        pluginId,
        type,
        handle,
        isHandleArray: multiRuleHandle,
        namespaceId: currentNamespaceId,
        callBack: (pluginHandles, useJSON) => {
          this.setState({ pluginHandleList: pluginHandles }, () => {
            if (useJSON) {
              setFieldsValue({
                handleType: "2",
                handleJSON: handle,
              });
            }
          });
        },
      },
    });
  }

  initRuleCondition = (props) => {
    const ruleConditions = props.ruleConditions || [
      {
        paramType: "uri",
        operator: "pathPattern",
        paramName: "/",
        paramValue: "",
      },
    ];
    this.state.ruleConditions = ruleConditions.map((condition) => ({
      ...condition,
    }));
  };

  initDics = () => {
    this.initDic("operator");
    this.initDic("matchMode");
    this.initDic("paramType");
  };

  initDic = (type) => {
    const { dispatch } = this.props;
    dispatch({
      type: "shenyuDict/fetchByType",
      payload: {
        type,
        callBack: (dics) => {
          this.setState({ [`${type}Dics`]: dics });
        },
      },
    });
  };

  checkConditions = () => {
    let { ruleConditions } = this.state;
    let result = true;
    if (ruleConditions) {
      ruleConditions.forEach((item, index) => {
        const { paramType, operator, paramName, paramValue } = item;
        if (
          !paramType ||
          !operator ||
          (operator !== "isBlank" && !paramValue)
        ) {
          message.destroy();
          message.error(`Line ${index + 1} condition is incomplete`);
          result = false;
        }
        if (!paramName?.trim()) {
          message.destroy();
          message.error(`Line ${index + 1} condition is incomplete`);
          result = false;
        }
      });
    } else {
      message.destroy();
      message.error(`Incomplete condition`);
      result = false;
    }

    return result;
  };

  handleSubmit = (e) => {
    e.preventDefault();
    const { form, multiRuleHandle } = this.props;
    const { ruleConditions, pluginHandleList } = this.state;
    if (!pluginHandleList) return;

    form.validateFieldsAndScroll((err, values) => {
      const {
        name,
        matchMode,
        logged,
        enabled,
        matchRestful,
        handleType,
        handleJSON,
      } = values;
      if (!err) {
        const submit = this.checkConditions();
        if (submit) {
          let handle;

          // commonRule
          switch (handleType) {
            case "1":
              handle = [];
              pluginHandleList.forEach((handleList, index) => {
                handle[index] = {};
                handleList.forEach((item) => {
                  handle[index][item.field] = values[item.field + index];
                });
              });
              handle = multiRuleHandle
                ? JSON.stringify(handle)
                : JSON.stringify(handle[0]);
              break;
            case "2":
              handle = handleJSON;
              break;
            default:
              break;
          }
          if (this.handleComponentRef) {
            // customizationRule
            const customHandle = this.handleComponentRef.getData(values);
            handle = JSON.stringify({
              ...JSON.parse(handle ?? "{}"),
              ...JSON.parse(customHandle),
            });
          }

          if (
            this.props.pluginName === "divide" &&
            !multiRuleHandle &&
            handleType === "1"
          ) {
            const canaryResult = this.canaryComponentRef
              ? this.canaryComponentRef.getData()
              : { valid: true };
            if (!canaryResult.valid) return;
            try {
              handle = mergeDivideHandle(
                this.props.handle,
                handle,
                canaryResult.canary,
              );
            } catch (error) {
              message.error(getIntlContent("SHENYU.PLUGIN.RULE.JSON.INVALID"));
              return;
            }
          }

          this.save({
            name,
            matchMode,
            handle,
            logged,
            enabled,
            matchRestful,
            sort: Number(values.sort),
            ruleConditions,
          });
        }
      }
    });
  };

  handleAdd = () => {
    let { ruleConditions } = this.state;
    ruleConditions.push({
      paramType: "uri",
      operator: "pathPattern",
      paramName: "/",
      paramValue: "",
    });

    this.setState({ ruleConditions });
  };

  handleImportApply = (conditions) => {
    const { ruleConditions } = this.state;
    const next = mergeConditions(ruleConditions, conditions);
    this.setState({ ruleConditions: next, importVisible: false });
  };

  handleDelete = (index) => {
    let { ruleConditions } = this.state;
    if (ruleConditions && ruleConditions.length > 1) {
      ruleConditions.splice(index, 1);
    } else {
      message.destroy();
      message.error("At least one condition");
    }
    this.setState({ ruleConditions });
  };

  handleAddHandle = () => {
    let { pluginHandleList } = this.state;
    let pluginHandle = pluginHandleList[0];
    let toAddPluginHandle = pluginHandle.map((e) => {
      return { ...e, value: null };
    });
    pluginHandleList.push(toAddPluginHandle);
    this.setState({
      pluginHandleList,
    });
  };

  handleDeleteHandle = (index) => {
    let { pluginHandleList } = this.state;
    if (pluginHandleList.length === 1) {
      message.destroy();
      message.error(getIntlContent("SHENYU.PLUGIN.HANDLE.TIP"));
    } else {
      pluginHandleList.splice(index, 1);
      this.setState({ pluginHandleList });
    }
  };

  save = (payload) => {
    const rows = payload.ruleConditions.slice();
    this.submittedConditions = rows;
    this.setState({ conditionErrors: null });
    this.props.handleOk(payload, (errorMessage) => {
      const errors = conditionErrorsFor(errorMessage, rows);
      if (!errors.size) return false;
      if (this.submittedConditions === rows)
        this.setState({ conditionErrors: errors });
      return true;
    });
  };

  conditionChange = (index, name, value, descriptor) => {
    this.setState((state) => ({
      ruleConditions: state.ruleConditions.map((condition, position) =>
        position === index
          ? changeCondition(condition, name, value, descriptor)
          : condition,
      ),
    }));
  };

  handleCopyData = (copyData) => {
    if (!copyData) {
      this.setState({ visible: false });
      return;
    }
    const { form } = this.props;
    const { ruleConditions, name, matchMode, logged, enabled, sort } = copyData;
    const formData = {
      name,
      matchMode: matchMode.toString(),
      logged,
      enabled,
      sort,
    };
    this.initRuleCondition({
      ruleConditions: ruleConditions.map((v) => {
        const {
          id: rawId,
          selectorId,
          dateCreated,
          dateUpdated,
          ...condition
        } = v;
        return condition;
      }),
    });
    form.setFieldsValue(formData);
    this.setState({ visible: false });
  };

  getParamValueInput = (item, index) => {
    if (item.operator === "TimeBefore" || item.operator === "TimeAfter") {
      const today = new Date();
      const defaultDay = `${today.getFullYear()}-${today.getMonth() + 1}-${today.getDate()}`;
      return (
        <div style={{ display: "flex", gap: 4 }}>
          <DatePicker
            onChangeWithDateFirst={false}
            style={{ width: "51%" }}
            format="yyyy-MM-dd"
            onChange={(day) => {
              this.conditionChange(
                index,
                "paramValue",
                `${day || formatDateString(defaultDay)} ${formatTimeString(item.paramValue)}`,
              );
            }}
            value={formatDate(item.paramValue)?.toDate()}
          />
          <TimePicker
            onChangeWithDateFirst={false}
            style={{ width: "49%" }}
            format="HH:mm:ss"
            onChange={(time) => {
              this.conditionChange(
                index,
                "paramValue",
                `${formatDateString(item.paramValue)} ${time || ""}`,
              );
            }}
            value={formatTime(item.paramValue)?.toDate()}
          />
        </div>
      );
    } else {
      return (
        <ConditionTextValue
          condition={item}
          onChange={(value) => this.conditionChange(index, "paramValue", value)}
        />
      );
    }
  };

  render() {
    let {
      onCancel,
      form,
      name = "",
      matchMode = "",
      logged = true,
      enabled = true,
      matchRestful = false,
      sort = "",
      multiRuleHandle,
      pluginName,
      handle,
    } = this.props;
    const {
      ruleConditions,
      pluginHandleList,
      operatorDics,
      matchModeDics,
      paramTypeDics,
      customRulePage,
      visible,
    } = this.state;

    let RuleHandleComponent;
    if (customRulePage && pluginHandleList) {
      RuleHandleComponent = ComposeRuleHandle;
    } else if (pluginHandleList) {
      RuleHandleComponent = CommonRuleHandle;
    }

    const { getFieldDecorator } = form;
    const formItemLayout = {
      labelCol: {
        sm: { span: 4 },
      },
      wrapperCol: {
        sm: { span: 20 },
      },
    };
    const formCheckLayout = {
      labelCol: {
        sm: { span: 18 },
      },
      wrapperCol: {
        sm: { span: 4 },
      },
    };
    return (
      <Modal
        width={1000}
        centered
        title={getIntlContent("SHENYU.RULE.NAME")}
        visible
        okText={getIntlContent("SHENYU.COMMON.SURE")}
        cancelText={getIntlContent("SHENYU.COMMON.CALCEL")}
        okButtonProps={{ disabled: !pluginHandleList }}
        onOk={this.handleSubmit}
        onCancel={onCancel}
      >
        <Form onSubmit={this.handleSubmit} className="login-form">
          <FormItem
            label={getIntlContent("SHENYU.PLUGIN.SELECTOR.LIST.COLUMN.NAME")}
            {...formItemLayout}
          >
            {getFieldDecorator("name", {
              rules: [
                {
                  required: true,
                  message: getIntlContent("SHENYU.COMMON.INPUTNAME"),
                },
              ],
              initialValue: name,
            })(
              <Input
                allowClear
                placeholder={getIntlContent(
                  "SHENYU.PLUGIN.SELECTOR.LIST.COLUMN.NAME",
                )}
                addonAfter={
                  <Button
                    size="small"
                    theme="borderless"
                    onClick={() => {
                      this.setState({ visible: true });
                    }}
                  >
                    {getIntlContent("SHENYU.PLUGIN.SEARCH.RULE.COPY")}
                  </Button>
                }
              />,
            )}
          </FormItem>
          <RuleCopy
            visible={visible}
            onOk={this.handleCopyData}
            onCancel={() => {
              this.setState({ visible: false });
            }}
          />
          <FormItem
            label={getIntlContent("SHENYU.COMMON.MATCHTYPE")}
            help={getIntlContent("SHENYU.CONDITION.MODE_HELP")}
            {...formItemLayout}
          >
            {getFieldDecorator("matchMode", {
              rules: [
                {
                  required: true,
                  message: getIntlContent("SHENYU.COMMON.INPUTMATCHTYPE"),
                },
              ],
              initialValue: `${matchMode}`,
            })(
              <Select>
                {matchModeDics &&
                  matchModeDics.map((item) => {
                    return (
                      <Option key={item.dictValue} value={item.dictValue}>
                        {item.dictName}
                      </Option>
                    );
                  })}
              </Select>,
            )}
          </FormItem>
          <div className={styles.condition}>
            <FormItem
              label={getIntlContent("SHENYU.COMMON.CONDITION")}
              required
              {...formItemLayout}
            >
              <MatchingConditionCatalog
                namespaceId={this.props.currentNamespaceId}
              >
                {ruleConditions.map((item, index) => {
                  return (
                    <Row key={index} gutter={8}>
                      <Col span={5}>
                        <ConditionSourceSelect
                          condition={item}
                          dictionary={paramTypeDics}
                          onChange={(value, descriptor) =>
                            this.conditionChange(
                              index,
                              "paramType",
                              value,
                              descriptor,
                            )
                          }
                        />
                      </Col>
                      <ConditionNameField
                        condition={item}
                        onChange={(value) =>
                          this.conditionChange(index, "paramName", value)
                        }
                      />
                      <Col span={4}>
                        <ConditionOperatorSelect
                          source={item.paramType}
                          value={item.operator}
                          dictionary={operatorDics}
                          onChange={(value) =>
                            this.conditionChange(index, "operator", value)
                          }
                        />
                      </Col>
                      <Col
                        span={7}
                        style={{
                          display:
                            item.operator === "isBlank" ? "none" : "block",
                        }}
                      >
                        {this.getParamValueInput(item, index)}
                      </Col>
                      <Col span={4}>
                        <Button
                          type="danger"
                          htmlType="button"
                          onClick={() => {
                            this.handleDelete(index);
                          }}
                        >
                          {getIntlContent("SHENYU.COMMON.DELETE.NAME")}
                        </Button>
                      </Col>
                      {this.state.conditionErrors?.has(item) && (
                        <Col span={24}>
                          <ConditionErrors
                            errors={this.state.conditionErrors.get(item)}
                          />
                        </Col>
                      )}
                    </Row>
                  );
                })}
              </MatchingConditionCatalog>
            </FormItem>
            <FormItem label={" "} colon={false} {...formItemLayout}>
              <Button
                className={styles.addButton}
                onClick={this.handleAdd}
                type="primary"
              >
                {getIntlContent("SHENYU.COMMON.ADD")}{" "}
                {getIntlContent("SHENYU.COMMON.CONDITION")}
              </Button>
              <Button
                style={{ marginLeft: 8 }}
                onClick={() => this.setState({ importVisible: true })}
              >
                Import from request
              </Button>
            </FormItem>
          </div>
          <ImportConditionsModal
            visible={this.state.importVisible}
            onCancel={() => this.setState({ importVisible: false })}
            onApply={this.handleImportApply}
          />
          {RuleHandleComponent && (
            <RuleHandleComponent
              onRef={(handleComponentRef) => {
                this.handleComponentRef = handleComponentRef;
              }}
              pluginName={pluginName}
              onAddPluginHandle={this.handleAddHandle}
              onDeletePluginHandle={this.handleDeleteHandle}
              form={form}
              pluginHandleList={pluginHandleList}
              handle={handle}
              multiRuleHandle={multiRuleHandle}
            />
          )}
          {pluginName === "divide" &&
            !multiRuleHandle &&
            pluginHandleList &&
            pluginHandleList.length > 0 && (
              <CanaryRuleHandle
                ref={(ref) => {
                  this.canaryComponentRef = ref;
                }}
                handle={handle}
                dictionaries={{
                  paramType: paramTypeDics,
                  operator: operatorDics,
                }}
              />
            )}
          <FormItem
            label={getIntlContent("SHENYU.SELECTOR.EXEORDER")}
            help={getIntlContent("SHENYU.CONDITION.PRIORITY_HELP")}
            {...formItemLayout}
          >
            {getFieldDecorator("sort", {
              initialValue: sort,
              rules: [
                {
                  required: true,
                  message: getIntlContent("SHENYU.SELECTOR.INPUTNUMBER"),
                },
                {
                  pattern: /^([1-9][0-9]{0,2}|1000)$/,
                  message: getIntlContent("SHENYU.SELECTOR.INPUTNUMBER"),
                },
              ],
            })(
              <Input
                allowClear
                placeholder={getIntlContent("SHENYU.SELECTOR.INPUTORDER")}
              />,
            )}
          </FormItem>
          <FormItem label={" "} colon={false} {...formItemLayout}>
            <div className={styles.layout}>
              <FormItem
                style={{ margin: "0 30px" }}
                {...formCheckLayout}
                label={getIntlContent("SHENYU.SELECTOR.PRINTLOG")}
              >
                {getFieldDecorator("logged", {
                  initialValue: logged,
                  valuePropName: "checked",
                  rules: [{ required: true }],
                })(<Switch />)}
              </FormItem>
              <FormItem
                {...formCheckLayout}
                label={getIntlContent("SHENYU.SELECTOR.WHETHEROPEN")}
              >
                {getFieldDecorator("enabled", {
                  initialValue: enabled,
                  valuePropName: "checked",
                  rules: [{ required: true }],
                })(<Switch />)}
              </FormItem>
              <FormItem
                style={{ margin: "0 30px" }}
                {...formCheckLayout}
                label={getIntlContent("SHENYU.SELECTOR.MATCHRESTFUL")}
              >
                {getFieldDecorator("matchRestful", {
                  initialValue: matchRestful,
                  valuePropName: "checked",
                  rules: [{ required: true }],
                })(<Switch />)}
              </FormItem>
            </div>
          </FormItem>
        </Form>
      </Modal>
    );
  }
}

export default Form.create()(AddModal);
