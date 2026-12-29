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

import React, { Component, Fragment } from "react";
import Button from "@douyinfe/semi-ui/lib/es/button";
import Tooltip from "@douyinfe/semi-ui/lib/es/tooltip";
import Popconfirm from "@douyinfe/semi-ui/lib/es/popconfirm";
import Row from "@douyinfe/semi-ui/lib/es/grid/row";
import Col from "@douyinfe/semi-ui/lib/es/grid/col";
import Card from "@douyinfe/semi-ui/lib/es/card";
import DatePicker from "@douyinfe/semi-ui/lib/es/datePicker";
import TimePicker from "@douyinfe/semi-ui/lib/es/timePicker";
import Tabs from "@douyinfe/semi-ui/lib/es/tabs";
import Divider from "@douyinfe/semi-ui/lib/es/divider";
import { connect } from "react-redux";
import classnames from "classnames";
import InputNumber from "../../../components/ui/InputNumber";
import ResourceIcon from "../../../components/ui/ResourceIcon";
import Switch from "../../../components/ui/Switch";
import Input from "../../../components/ui/Input";
import Select from "../../../components/ui/Select";
import Form from "../../../components/ui/Form";
import Modal from "../../../components/ui/Modal";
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
import editor from "./Editor.module.less";
import styles from "../index.module.less";
import { getIntlContent } from "../../../utils/IntlUtils";
import SelectorCopy from "./SelectorCopy";
import ImportConditionsModal from "./ImportConditionsModal";
import { mergeConditions } from "../../../utils/conditionDraft";
import {
  findKeyByValue,
  formatDate,
  formatTime,
  formatDateString,
  formatTimeString,
} from "../../../utils/utils";
import { checkRulePattern } from "../../../utils/regExpRule";
import DiscoveryLookupModal from "../Discovery/DiscoveryLookupModal";
import { getUpstreamLabels } from "../../../utils/upstreamLabels";
import EditableFormTable from "../Discovery/DiscoveryUpstreamTable.js";
import { buildHandle } from "./selectorHandle";

const { Item } = Form;
const { TabPane } = Tabs;
const { Option } = Select;

const formItemLayout = {
  labelCol: { sm: { span: 3 } },
  wrapperCol: { sm: { span: 21 } },
};
const formCheckLayout = {
  labelCol: { sm: { span: 18 } },
  wrapperCol: { sm: { span: 4 } },
};
const isDivideUpstreamsRequiresForPlugin = (pluginId) => {
  // 8:   springCloud
  return ["8"].includes(pluginId);
};

let id = 0;

@connect(({ pluginHandle, global, shenyuDict, discovery }) => ({
  pluginHandle,
  platform: global.platform,
  currentNamespaceId: global.currentNamespaceId,
  shenyuDict,
  discovery,
}))
class AddModal extends Component {
  constructor(props) {
    super(props);
    const { handle, pluginId } = props;
    let selectValue = `${props.type}` || null;
    let data = {};
    if (handle) {
      try {
        data = JSON.parse(handle);
      } catch (e) {
        // eslint-disable-next-line no-console
        console.error(e);
      }
    }

    const { divideUpstreams = [], gray = false, serviceId = "" } = data;
    const {
      discoveryUpstreams = [],
      isDiscovery,
      isAdd = true,
      discoveryConfig = {},
    } = this.props;

    if (isDivideUpstreamsRequiresForPlugin(pluginId)) {
      id = divideUpstreams.length;
    }

    this.state = {
      selectValue,
      gray,
      serviceId,
      divideUpstreams,
      visible: false,
      pluginHandleList: [],
      handleStatus: "loading",
      upstreams: discoveryUpstreams,
      editingUpstream: false,
      recordCount: discoveryUpstreams ? discoveryUpstreams.length : 0,
      discoveryHandler: null,
      defaultValueList: null,
      configPropsJson: {},
      selectedDiscoveryValue: "local",
      showDiscoveryImportModal: false,
      importVisible: false,
      importedDiscoveryId: "",
    };

    this.initSelectorCondition(props);

    if (isDiscovery && !isAdd) {
      this.state.configPropsJson = JSON.parse(discoveryConfig.props);
      this.state.selectedDiscoveryValue = discoveryConfig.discoveryType;
    }
  }

  componentDidMount() {
    this.initDics();
    this.props.dispatch({
      type: "discovery/fetchEnumType",
    });
    this.handleLoadFields();
  }

  handleLoadFields = () => {
    const { dispatch, pluginId, handle, multiSelectorHandle, isDiscovery } =
      this.props;
    this.setState({ handleStatus: "loading" });
    dispatch({
      type: "pluginHandle/fetchByPluginId",
      onError: this.requiresHandles()
        ? () => this.setState({ handleStatus: "failed" })
        : undefined,
      payload: {
        pluginId,
        type: 1,
        handle,
        isHandleArray: multiSelectorHandle,
        callBack: (pluginHandles) => {
          this.setState({
            pluginHandleList: pluginHandles,
            handleStatus: "ready",
          });
          if (isDiscovery && Object.keys(pluginHandles).length > 0) {
            const filteredArray = pluginHandles[0].filter(
              (item) => item.field !== "discoveryHandler",
            );

            const handlerArray = pluginHandles[0].filter(
              (item) => item.field === "discoveryHandler",
            );
            this.setState({ discoveryHandler: handlerArray });

            pluginHandles[0] = filteredArray;
            this.setState({ pluginHandleList: pluginHandles });

            if (handlerArray.length !== 0) {
              let defaultValue = handlerArray[0].defaultValue;
              this.setState({ defaultValueList: defaultValue.split(",") });
            }
          }
        },
      },
    });
  };

  handleSubmit = (e) => {
    if (this.isSubmitDisabled()) {
      e.preventDefault();
      return;
    }
    this.submitForm(e);
  };

  handleImportApply = (conditions) => {
    this.setState(({ selectorConditions }) => ({
      selectorConditions: mergeConditions(selectorConditions, conditions),
      importVisible: false,
    }));
  };

  handleAdd = () => {
    let { selectorConditions } = this.state;
    selectorConditions.push({
      paramType: "uri",
      operator: "pathPattern",
      paramName: "/",
      paramValue: "",
    });
    this.setState({ selectorConditions });
  };

  handleDelete = (index) => {
    let { selectorConditions } = this.state;
    if (selectorConditions && selectorConditions.length > 1) {
      selectorConditions.splice(index, 1);
    } else {
      message.destroy();
      message.error("At least one condition");
    }
    this.setState({ selectorConditions });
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
    const { pluginHandleList } = this.state;
    if (pluginHandleList.length === 1) {
      message.destroy();
      message.error(getIntlContent("SHENYU.PLUGIN.HANDLE.TIP"));
      return;
    }

    // Field names include the row index. Move live edits with each surviving row.
    const { form } = this.props;
    const values = form.getFieldsValue();
    const shifted = {};
    pluginHandleList.slice(index + 1).forEach((row, offset) => {
      const target = index + offset;
      row.forEach(({ field }) => {
        shifted[field + target] = values[field + (target + 1)];
      });
    });
    if (index < pluginHandleList.length - 1) form.setFieldsValue(shifted);
    this.setState({
      pluginHandleList: pluginHandleList.filter(
        (_, position) => position !== index,
      ),
    });
  };

  handleOptions() {
    const { discovery } = this.props;
    if (!discovery || !Array.isArray(discovery.typeEnums)) {
      return [];
    }
    return discovery.typeEnums.map((type) => (
      <Option key={type} value={type.toString()}>
        {type.toString()}
      </Option>
    ));
  }

  requiresHandles = () =>
    this.props.multiSelectorHandle && !this.props.isDiscovery;

  isSubmitDisabled = () =>
    this.state.editingUpstream ||
    (this.requiresHandles() && this.state.handleStatus !== "ready");

  submitForm = (e) => {
    e.preventDefault();
    const { form, multiSelectorHandle, pluginId, isDiscovery } = this.props;
    const {
      selectorConditions,
      selectValue,
      pluginHandleList,
      defaultValueList,
      configPropsJson,
      upstreams,
      importedDiscoveryId,
    } = this.state;
    if (isDiscovery) {
      try {
        upstreams.forEach((item) => getUpstreamLabels(item.props));
      } catch (error) {
        message.error(getIntlContent("SHENYU.UPSTREAM.LABELS.INVALID"));
        return;
      }
    }

    form.validateFieldsAndScroll((err, values) => {
      if (!err) {
        const mySubmit =
          selectValue !== "0" && this.checkConditions(selectorConditions);
        if (mySubmit || selectValue === "0") {
          if (isDiscovery) {
            if (
              new Set(upstreams.map((item) => item.url)).size !==
              upstreams.length
            ) {
              message.destroy();
              message.error(`Contains duplicate urls`);
              return;
            }
            // The discoveryProps refer to the attributes corresponding to each registration center mode
            const discoveryPropsJson = {};
            Object.entries(configPropsJson).forEach(([key]) => {
              discoveryPropsJson[key] = form.getFieldValue(key);
            });
            const discoveryProps = JSON.stringify(discoveryPropsJson);

            // The handler refers to the url, status, weight, protocol, etc. of the discovery module.
            let handler = {};
            if (defaultValueList !== null) {
              defaultValueList.forEach((item) => {
                if (values[item] !== undefined) {
                  handler[values[item]] = item;
                }
              });
            }
            handler = JSON.stringify(handler);

            this.save({
              ...values,
              sort: Number(values.sort),
              selectorConditions,
              handler,
              discoveryProps,
              upstreams,
              importedDiscoveryId,
            });
          } else {
            const handles = buildHandle(pluginHandleList, values, pluginId);
            const handle = JSON.stringify(
              multiSelectorHandle ? handles : handles[0],
            );
            this.save({
              ...values,
              handle:
                multiSelectorHandle && !handles.length && this.props.handle
                  ? this.props.handle
                  : handle,
              sort: Number(values.sort),
              selectorConditions,
            });
          }
        }
      }
    });
  };

  save = (payload) => {
    const rows = payload.selectorConditions.slice();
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
      selectorConditions: state.selectorConditions.map((condition, position) =>
        position === index
          ? changeCondition(condition, name, value, descriptor)
          : condition,
      ),
    }));
  };

  checkConditions = (selectorConditions) => {
    let result = true;
    if (selectorConditions) {
      selectorConditions.forEach((item, index) => {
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

  initSelectorCondition = (props) => {
    const selectorConditions = props.selectorConditions || [
      {
        paramType: "uri",
        operator: "pathPattern",
        paramName: "/",
        paramValue: "",
      },
    ];
    this.state.selectorConditions = selectorConditions.map((condition) => ({
      ...condition,
    }));
  };

  initDics = () => {
    this.initDic("operator");
    this.initDic("matchMode");
    this.initDic("paramType");
    this.initDic("discoveryMode");
  };

  initDic = (type) => {
    const { dispatch, isAdd = true } = this.props;
    dispatch({
      type: "shenyuDict/fetchByType",
      payload: {
        type,
        callBack: (dics) => {
          const nextState = { [`${type}Dics`]: dics };
          if (type === "discoveryMode" && isAdd) {
            let configProps = dics.filter(
              (item) => item.dictName === "zookeeper",
            );
            nextState.configPropsJson = JSON.parse(
              configProps[0]?.dictValue || "{}",
            );
          }
          this.setState(nextState);
        },
      },
    });
  };

  getSelectValue = (value) => {
    this.setState({
      selectValue: value,
    });
  };

  renderPluginHandler = () => {
    const { pluginHandleList, handleStatus, divideUpstreams, gray, serviceId } =
      this.state;
    const {
      form: { getFieldDecorator, getFieldValue, setFieldsValue },
      multiSelectorHandle,
      pluginId,
      isDiscovery,
    } = this.props;
    const labelWidth = 75;

    if (isDiscovery) {
      return;
    }

    if (multiSelectorHandle && handleStatus === "loading") {
      return (
        <p role="status">{getIntlContent("SHENYU.SELECTOR.HANDLE.LOADING")}</p>
      );
    }
    if (multiSelectorHandle && handleStatus === "failed") {
      return (
        <div role="alert">
          {getIntlContent("SHENYU.SELECTOR.HANDLE.LOAD.FAILED")}
          <Button
            htmlType="button"
            theme="borderless"
            onClick={this.handleLoadFields}
          >
            {getIntlContent("SHENYU.COMMON.PAGE.RETRY")}
          </Button>
        </div>
      );
    }

    if (isDivideUpstreamsRequiresForPlugin(pluginId)) {
      getFieldDecorator("keys", {
        initialValue: Array.from({
          length: divideUpstreams.length,
        }).map((_, i) => i),
      });
      const keys = getFieldValue("keys");
      const Rule = keys.map((key, index) => (
        <Item
          required
          key={key}
          {...(index === 0
            ? { labelCol: { span: 3 }, wrapperCol: { span: 21 } }
            : { wrapperCol: { span: 21, offset: 3 } })}
          label={index === 0 ? "divideUpstreams" : ""}
        >
          <Card>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifycontent: "space-between",
              }}
            >
              <div style={{ flex: 1 }}>
                <Row gutter={30}>
                  <Col span={10}>
                    <Item
                      label="protocol"
                      {...{ labelCol: { span: 9 }, wrapperCol: { span: 15 } }}
                    >
                      {getFieldDecorator(`divideUpstreams[${key}].protocol`, {
                        initialValue: divideUpstreams[key]
                          ? divideUpstreams[key].protocol
                          : "",
                        rules: [
                          {
                            required: true,
                            message: "protocol is required",
                          },
                        ],
                      })(<Input allowClear />)}
                    </Item>
                  </Col>
                  <Col span={14} style={{ marginLeft: "-20px" }}>
                    <Item
                      label="upstreamUrl"
                      {...{ labelCol: { span: 9 }, wrapperCol: { span: 15 } }}
                    >
                      {getFieldDecorator(
                        `divideUpstreams[${key}].upstreamUrl`,
                        {
                          initialValue: divideUpstreams[key]
                            ? divideUpstreams[key].upstreamUrl
                            : "",
                          rules: [
                            {
                              required: true,
                              message: "upstreamUrl is required",
                            },
                          ],
                        },
                      )(<Input allowClear />)}
                    </Item>
                  </Col>
                </Row>
                <Row gutter={30}>
                  <Col span={10}>
                    <Item
                      label="weight"
                      {...{ labelCol: { span: 9 }, wrapperCol: { span: 15 } }}
                    >
                      {getFieldDecorator(`divideUpstreams[${key}].weight`, {
                        initialValue: divideUpstreams[key]
                          ? divideUpstreams[key].weight
                          : "",
                        rules: [
                          {
                            required: true,
                            message: "weight is required",
                          },
                        ],
                      })(
                        <InputNumber
                          min={0}
                          max={100}
                          style={{ width: "100%" }}
                        />,
                      )}
                    </Item>
                  </Col>
                  <Col span={14} style={{ marginLeft: "-20px" }}>
                    <Item
                      label="timestamp"
                      {...{ labelCol: { span: 9 }, wrapperCol: { span: 15 } }}
                    >
                      {getFieldDecorator(`divideUpstreams[${key}].timestamp`, {
                        initialValue: divideUpstreams[key]
                          ? divideUpstreams[key].timestamp
                          : "",
                        rules: [
                          {
                            required: true,
                            message: "timestamp is required",
                          },
                        ],
                      })(<InputNumber style={{ width: "100%" }} />)}
                    </Item>
                  </Col>
                </Row>
                <Row gutter={30}>
                  <Col span={10}>
                    <Item
                      label="status"
                      {...{ labelCol: { span: 9 }, wrapperCol: { span: 15 } }}
                    >
                      {getFieldDecorator(`divideUpstreams[${key}].status`, {
                        initialValue: divideUpstreams[key]
                          ? divideUpstreams[key].status
                          : false,
                        valuePropName: "checked",
                        rules: [
                          {
                            required: true,
                            message: "status is required",
                          },
                        ],
                      })(<Switch />)}
                    </Item>
                  </Col>
                  <Col span={14} style={{ marginLeft: "-20px" }}>
                    <Item
                      label="warmup"
                      {...{ labelCol: { span: 9 }, wrapperCol: { span: 15 } }}
                    >
                      {getFieldDecorator(`divideUpstreams[${key}].warmup`, {
                        initialValue: divideUpstreams[key]
                          ? divideUpstreams[key].warmup
                          : "",
                        rules: [
                          {
                            required: true,
                            message: "warmup is required",
                          },
                        ],
                      })(<InputNumber style={{ width: "100%" }} />)}
                    </Item>
                  </Col>
                </Row>
              </div>
              <div style={{ width: 64, textAlign: "right" }}>
                <ResourceIcon
                  onClick={() => {
                    setFieldsValue({
                      keys: keys.filter((k) => k !== key),
                    });
                  }}
                  type="minus-circle-o"
                  style={{
                    fontSize: 18,
                    color: "#ff0000",
                    cursor: "pointer",
                  }}
                />
              </div>
            </div>
          </Card>
        </Item>
      ));

      return (
        <div className={styles.springCloud}>
          <Item label="serviceId" {...formItemLayout}>
            <div style={{ display: "flex", alignItems: "center" }}>
              {getFieldDecorator("serviceId", {
                initialValue: serviceId,
                rules: [
                  {
                    required: true,
                  },
                ],
              })(
                <Input
                  style={{ width: "50%" }}
                  allowClear
                  placeholder="serviceId"
                />,
              )}

              <Item label="gray" {...formCheckLayout} style={{ margin: 0 }}>
                {getFieldDecorator("gray", {
                  valuePropName: "checked",
                  initialValue: gray,
                  rules: [
                    {
                      required: true,
                    },
                  ],
                })(<Switch />)}
              </Item>
            </div>
          </Item>
          {Rule}
          <Item label="" {...{ wrapperCol: { span: 21, offset: 3 } }}>
            <Button
              className={styles.addButton}
              type="primary"
              onClick={() => {
                const keysData = getFieldValue("keys");
                // eslint-disable-next-line no-plusplus
                const nextKeys = keysData.concat(id++);
                setFieldsValue({
                  keys: nextKeys,
                });
              }}
            >
              Add divide upstream
            </Button>
          </Item>
        </div>
      );
    }

    if (Array.isArray(pluginHandleList) && pluginHandleList.length) {
      return (
        <Item label={getIntlContent("SHENYU.COMMON.DEAL")} {...formItemLayout}>
          <div
            className={styles.handleWrap}
            style={{
              marginTop: 0,
            }}
          >
            <div>
              {pluginHandleList.map((handleList, index) => {
                return (
                  <div
                    key={index}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      flexDirection: "row",
                    }}
                  >
                    <ul
                      className={classnames({
                        [styles.handleUl]: true,
                        [styles.handleSelectorUl]: true,
                        [styles.springUl]: true,
                      })}
                      style={{
                        width: "100%",
                        padding: 0,
                        marginBottom: "-6px",
                      }}
                    >
                      {handleList &&
                        handleList.map((item) => {
                          let required = item.required === "1";
                          let defaultValue =
                            item.value === 0 || item.value === false
                              ? item.value
                              : item.value || item.defaultValue;
                          let placeholder = item.label || item.placeholder;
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
                          if (item.dataType === 1) {
                            return (
                              <li key={fieldName}>
                                <Tooltip content={placeholder}>
                                  <div>
                                    <Item>
                                      {getFieldDecorator(fieldName, {
                                        rules,
                                        initialValue: defaultValue,
                                      })(
                                        <Input
                                          allowClear
                                          addonBefore={
                                            <div style={{ width: labelWidth }}>
                                              {item.label}
                                            </div>
                                          }
                                          placeholder={placeholder}
                                          key={fieldName}
                                        />,
                                      )}
                                    </Item>
                                  </div>
                                </Tooltip>
                              </li>
                            );
                          } else if (item.dataType === 3 && item.dictOptions) {
                            return (
                              <li key={fieldName}>
                                <Tooltip content={placeholder}>
                                  <div>
                                    <Item>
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
                                          style={{ width: "100%" }}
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
                                                {option.dictName} ({item.label})
                                              </Option>
                                            );
                                          })}
                                        </Select>,
                                      )}
                                    </Item>
                                  </div>
                                </Tooltip>
                              </li>
                            );
                          } else {
                            return (
                              <li key={fieldName}>
                                <Tooltip content={item.label}>
                                  <div>
                                    <Item>
                                      {getFieldDecorator(fieldName, {
                                        rules,
                                        initialValue: defaultValue,
                                      })(
                                        <Input
                                          allowClear
                                          addonBefore={
                                            <div style={{ width: labelWidth }}>
                                              {item.label}
                                            </div>
                                          }
                                          placeholder={placeholder}
                                          key={fieldName}
                                          onChange={(e) => {
                                            this.onDealChange(
                                              e.target.value,
                                              item,
                                            );
                                          }}
                                        />,
                                      )}
                                    </Item>
                                  </div>
                                </Tooltip>
                              </li>
                            );
                          }
                        })}
                    </ul>
                    {multiSelectorHandle && (
                      <div style={{ width: 80 }}>
                        <Popconfirm
                          title={getIntlContent("SHENYU.COMMON.DELETE")}
                          position="bottom"
                          onCancel={(e) => {
                            e?.stopPropagation();
                          }}
                          onConfirm={(e) => {
                            e?.stopPropagation();
                            this.handleDeleteHandle(index);
                          }}
                          okText={getIntlContent("SHENYU.COMMON.SURE")}
                          cancelText={getIntlContent("SHENYU.COMMON.CALCEL")}
                        >
                          <Button type="danger">
                            {getIntlContent("SHENYU.COMMON.DELETE.NAME")}
                          </Button>
                        </Popconfirm>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {multiSelectorHandle && (
              <div style={{ width: 80, marginLeft: 5 }}>
                <Button onClick={this.handleAddHandle} type="primary">
                  {getIntlContent("SHENYU.COMMON.ADD")}
                </Button>
              </div>
            )}
          </div>
        </Item>
      );
    }
    return null;
  };

  handleCopyData = (copyData) => {
    if (!copyData) {
      this.setState({ visible: false });
      return;
    }
    const { form } = this.props;
    const {
      selectorConditions,
      name,
      type,
      matchMode,
      continued,
      logged,
      enabled,
      sort,
    } = copyData;

    const formData = {
      name,
      type: type.toString(),
      continued,
      logged,
      enabled,
      sort,
    };

    if (formData.type === "1") {
      formData.matchMode = matchMode.toString();
      this.initSelectorCondition({
        selectorConditions: selectorConditions.map((v) => {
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
    }
    form.setFieldsValue(formData);
    this.setState({ visible: false, selectValue: formData.type });
  };

  handleImportDiscoveryConfig = (configData) => {
    const { form } = this.props;
    const {
      type = "",
      serverList = "",
      id: discoveryId = "",
      props = "{}",
    } = configData || {};
    let configPropsJson = {};
    try {
      configPropsJson = JSON.parse(props) || {};
    } catch (e) {
      configPropsJson = {};
    }
    const formData = {
      selectedDiscoveryType: type,
      serverList,
      ...configPropsJson,
    };
    this.setState(
      {
        selectedDiscoveryValue: type,
        showDiscoveryImportModal: false,
        importedDiscoveryId: discoveryId,
        configPropsJson,
      },
      () => {
        form.setFieldsValue(formData);
      },
    );
  };

  onDealChange = (value, item) => {
    item.value = value;
  };

  handleTableChange = (newData) => {
    this.setState({ upstreams: newData });
  };

  handleCountChange = (newCount) => {
    this.setState({ recordCount: newCount });
  };

  handleDiscoveryValueChange = (value) => {
    this.setState({ selectedDiscoveryValue: value, importedDiscoveryId: "" });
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

  renderBasicConfig = () => {
    let {
      form,
      name = "",
      platform,
      type = "",
      matchMode = "",
      continued = true,
      logged = true,
      enabled = true,
      matchRestful = false,
      sort,
    } = this.props;

    const {
      selectorConditions,
      selectValue,
      operatorDics,
      matchModeDics,
      paramTypeDics,
      visible,
    } = this.state;

    type = `${type.toString()}` || "1";
    let { selectorTypeEnums } = platform;
    const { getFieldDecorator } = form;
    return (
      <>
        <Item label={getIntlContent("SHENYU.PLUGIN.SELECTOR.LIST.COLUMN.NAME")}>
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
                  {getIntlContent("SHENYU.SELECTOR.COPY")}
                </Button>
              }
            />,
          )}
        </Item>
        <SelectorCopy
          visible={visible}
          onOk={this.handleCopyData}
          onCancel={() => {
            this.setState({ visible: false });
          }}
        />
        <Item
          label={getIntlContent("SHENYU.COMMON.TYPE")}
          help={getIntlContent("SHENYU.CONDITION.SELECTOR_SCOPE_HELP")}
        >
          {getFieldDecorator("type", {
            rules: [
              {
                required: true,
                message: getIntlContent("SHENYU.COMMON.INPUTTYPE"),
              },
            ],
            initialValue: type,
          })(
            <Select
              placeholder={getIntlContent("SHENYU.COMMON.TYPE")}
              onChange={(value) => this.getSelectValue(value)}
            >
              {selectorTypeEnums.map((item) => {
                return (
                  <Option key={item.code} value={item.code.toString()}>
                    {getIntlContent(
                      `SHENYU.COMMON.SELECTOR.TYPE.${item.name.toUpperCase()}`,
                      item.name,
                    )}
                  </Option>
                );
              })}
            </Select>,
          )}
        </Item>
        {selectValue !== "0" && (
          <>
            <Item
              label={getIntlContent("SHENYU.COMMON.MATCHTYPE")}
              help={getIntlContent("SHENYU.CONDITION.MODE_HELP")}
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
                <Select placeholder={getIntlContent("SHENYU.COMMON.MATCHTYPE")}>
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
            </Item>
            <Item label={getIntlContent("SHENYU.COMMON.CONDITION")} required>
              <MatchingConditionCatalog
                namespaceId={this.props.currentNamespaceId}
              >
                {selectorConditions.map((item, index) => {
                  return (
                    <div key={index} className={editor["condition-row"]}>
                      <div>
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
                      </div>
                      <ConditionNameField
                        condition={item}
                        onChange={(value) =>
                          this.conditionChange(index, "paramName", value)
                        }
                      />
                      <div>
                        <ConditionOperatorSelect
                          source={item.paramType}
                          value={item.operator}
                          dictionary={operatorDics}
                          onChange={(value) =>
                            this.conditionChange(index, "operator", value)
                          }
                        />
                      </div>

                      <div
                        className={editor["condition-value"]}
                        style={{
                          display:
                            item.operator === "isBlank" ? "none" : "block",
                        }}
                      >
                        <Tooltip content={item.paramValue}>
                          <div>{this.getParamValueInput(item, index)}</div>
                        </Tooltip>
                      </div>
                      <div className={editor["remove-condition"]}>
                        <Button
                          htmlType="button"
                          type="danger"
                          onClick={() => {
                            this.handleDelete(index);
                          }}
                        >
                          {getIntlContent("SHENYU.COMMON.DELETE.NAME")}
                        </Button>
                      </div>
                      {this.state.conditionErrors?.has(item) && (
                        <div className={editor["condition-errors"]}>
                          <ConditionErrors
                            errors={this.state.conditionErrors.get(item)}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </MatchingConditionCatalog>
              <div className={editor.actions}>
                <Button
                  htmlType="button"
                  onClick={this.handleAdd}
                  type="primary"
                >
                  {getIntlContent("SHENYU.RULE.ADD_CONDITION")}
                </Button>
                <Button
                  htmlType="button"
                  onClick={() => this.setState({ importVisible: true })}
                >
                  {getIntlContent("SHENYU.RULE.IMPORT_REQUEST")}
                </Button>
              </div>
            </Item>
          </>
        )}
        {this.renderPluginHandler()}
        <Item
          label={getIntlContent("SHENYU.SELECTOR.EXEORDER")}
          help={getIntlContent("SHENYU.CONDITION.PRIORITY_HELP")}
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
        </Item>
        <div className={editor.switches}>
          <Item
            label={getIntlContent("SHENYU.SELECTOR.CONTINUE")}
            help={getIntlContent("SHENYU.CONDITION.CONTINUE_HELP")}
          >
            {getFieldDecorator("continued", {
              initialValue: continued,
              valuePropName: "checked",
              rules: [{ required: true }],
            })(<Switch />)}
          </Item>
          <Item label={getIntlContent("SHENYU.SELECTOR.PRINTLOG")}>
            {getFieldDecorator("logged", {
              initialValue: logged,
              valuePropName: "checked",
              rules: [{ required: true }],
            })(<Switch />)}
          </Item>
          <Item label={getIntlContent("SHENYU.SELECTOR.WHETHEROPEN")}>
            {getFieldDecorator("enabled", {
              initialValue: enabled,
              valuePropName: "checked",
              rules: [{ required: true }],
            })(<Switch />)}
          </Item>
          <Item label={getIntlContent("SHENYU.SELECTOR.MATCHRESTFUL")}>
            {getFieldDecorator("matchRestful", {
              initialValue: matchRestful,
              valuePropName: "checked",
              rules: [{ required: true }],
            })(<Switch />)}
          </Item>
        </div>
      </>
    );
  };

  renderDiscoveryConfig = () => {
    const { form, isAdd = true, discoveryConfig = {} } = this.props;
    const {
      discoveryModeDics,
      upstreams,
      recordCount,
      discoveryHandler,
      defaultValueList,
      configPropsJson,
      selectedDiscoveryValue,
    } = this.state;
    const { getFieldDecorator } = form;
    return (
      <>
        <Item
          label={getIntlContent("SHENYU.DISCOVERY.CONFIGURATION.TYPE")}
          {...formItemLayout}
        >
          {getFieldDecorator("selectedDiscoveryType", {
            rules: [
              {
                required: true,
                message: getIntlContent(
                  "SHENYU.DISCOVERY.CONFIGURATION.TYPE.INPUT",
                ),
              },
            ],
            initialValue:
              discoveryConfig.discoveryType !== ""
                ? discoveryConfig.discoveryType
                : "local",
          })(
            <Select
              placeholder={getIntlContent(
                "SHENYU.DISCOVERY.CONFIGURATION.TYPE.INPUT",
              )}
              disabled={!isAdd}
              onChange={(value) => {
                this.handleDiscoveryValueChange(value);
                let configProps = discoveryModeDics.filter(
                  (item) => item.dictName === value,
                );
                let propsEntries = JSON.parse(
                  configProps[0]?.dictValue || "{}",
                );
                this.setState({ configPropsJson: propsEntries });
              }}
            >
              {this.handleOptions()}
            </Select>,
          )}
        </Item>

        {selectedDiscoveryValue !== "local" ? (
          <>
            <Item
              label={getIntlContent("SHENYU.DISCOVERY.SELECTOR.LISTENERNODE")}
              {...formItemLayout}
            >
              {getFieldDecorator("listenerNode", {
                rules: [
                  {
                    required: true,
                    message: getIntlContent(
                      "SHENYU.DISCOVERY.SELECTOR.LISTENERNODE.INPUT",
                    ),
                  },
                ],
                initialValue: discoveryConfig.listenerNode,
              })(
                <Input
                  allowClear
                  disabled={!isAdd}
                  placeholder={getIntlContent(
                    "SHENYU.DISCOVERY.SELECTOR.LISTENERNODE.INPUT",
                  )}
                />,
              )}
            </Item>

            {discoveryHandler !== null &&
              Array.isArray(discoveryHandler) &&
              discoveryHandler.length !== 0 && (
                <Item
                  label={getIntlContent("SHENYU.DISCOVERY.SELECTOR.HANDLER")}
                  {...formItemLayout}
                >
                  <div
                    className={styles.handleWrap}
                    style={{
                      display: "flex",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        flexDirection: "row",
                      }}
                    >
                      <ul
                        className={classnames({
                          [styles.handleUl]: true,
                          [styles.springUl]: true,
                        })}
                        style={{ width: "100%" }}
                      >
                        {(() => {
                          let item = discoveryHandler[0];
                          let checkRule = item.checkRule;
                          let required = item.required === "1";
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
                          if (defaultValueList != null) {
                            return defaultValueList.map((value, index) => (
                              <li key={index}>
                                <Item>
                                  {getFieldDecorator(value, {
                                    initialValue:
                                      isAdd === true
                                        ? findKeyByValue(
                                            discoveryConfig.handler,
                                            value,
                                          )
                                        : findKeyByValue(
                                            JSON.parse(discoveryConfig.handler),
                                            value,
                                          ),
                                    rules,
                                  })(
                                    <Input
                                      allowClear
                                      disabled={!isAdd}
                                      addonAfter={
                                        <div style={{ width: "50px" }}>
                                          {value}
                                        </div>
                                      }
                                      placeholder={`Your ${value}`}
                                      key={value}
                                    />,
                                  )}
                                </Item>
                              </li>
                            ));
                          }
                        })()}
                      </ul>
                    </div>
                  </div>
                </Item>
              )}

            <Item
              label={getIntlContent(
                "SHENYU.DISCOVERY.CONFIGURATION.SERVERLIST",
              )}
              {...formItemLayout}
            >
              {getFieldDecorator("serverList", {
                rules: [
                  {
                    required: true,
                    message: getIntlContent(
                      "SHENYU.DISCOVERY.CONFIGURATION.SERVERLIST.INPUT",
                    ),
                  },
                ],
                initialValue: discoveryConfig.serverList,
              })(
                <Input
                  allowClear
                  disabled={!isAdd}
                  placeholder={getIntlContent(
                    "SHENYU.DISCOVERY.CONFIGURATION.SERVERLIST.INPUT",
                  )}
                />,
              )}
            </Item>

            {Object.keys(configPropsJson).length > 0 && (
              <div
                style={{
                  marginLeft: "60px",
                  marginTop: "15px",
                  marginBottom: "15px",
                  fontWeight: "500",
                }}
              >
                {getIntlContent("SHENYU.DISCOVERY.CONFIGURATION.PROPS")}
                <span style={{ marginLeft: "2px", fontWeight: "500" }}>:</span>
              </div>
            )}

            <div
              style={{
                marginLeft: "40px",
                marginRight: "35px",
                display: "flex",
                alignItems: "baseline",
              }}
            >
              <div style={{ marginLeft: "8px", width: "100%" }}>
                <Row gutter={[16, 4]} justify="center">
                  {Object.entries(configPropsJson).map(([key, value]) => (
                    <Col span={12} key={key}>
                      <Item>
                        {getFieldDecorator(key, {
                          initialValue: value,
                        })(
                          <Input
                            allowClear
                            disabled={!isAdd}
                            placeholder={isAdd ? `Enter ${key}` : ""}
                            addonBefore={key}
                            style={{ width: "100%" }}
                          />,
                        )}
                      </Item>
                    </Col>
                  ))}
                </Row>
              </div>
            </div>

            {isAdd !== true ? (
              <>
                <Divider>
                  {getIntlContent("SHENYU.DISCOVERY.SELECTOR.UPSTREAM")}
                </Divider>
                <EditableFormTable
                  onEditingChange={(editingUpstream) =>
                    this.setState({ editingUpstream })
                  }
                  isLocal={false}
                  dataSource={upstreams}
                  recordCount={recordCount}
                  onTableChange={this.handleTableChange}
                  onCountChange={this.handleCountChange}
                />
                {/* <Table dataSource={upstreams} columns={columns} />; */}
              </>
            ) : null}
          </>
        ) : (
          <>
            <Divider>
              {getIntlContent("SHENYU.DISCOVERY.SELECTOR.UPSTREAM")}
            </Divider>
            <EditableFormTable
              onEditingChange={(editingUpstream) =>
                this.setState({ editingUpstream })
              }
              isLocal={true}
              dataSource={upstreams}
              recordCount={recordCount}
              onTableChange={this.handleTableChange}
              onCountChange={this.handleCountChange}
            />
          </>
        )}
      </>
    );
  };

  render() {
    const { onCancel, isDiscovery, isAdd = true } = this.props;
    const operations = (
      <Button
        type="primary"
        icon={<ResourceIcon type="import" />}
        onClick={() => {
          this.setState({ showDiscoveryImportModal: true });
        }}
        disabled={!isAdd}
      >
        {getIntlContent("SHENYU.DISCOVERY.SELECTOR.CONFIG.IMPORT")}
      </Button>
    );
    return (
      <Modal
        width="1100px"
        centered
        title={this.props.modalTitle || getIntlContent("SHENYU.SELECTOR.NAME")}
        // visible here defaults to true, because the visibility of modal is determined by the popup attribute in index.js
        visible
        okText={getIntlContent("SHENYU.COMMON.SURE")}
        cancelText={getIntlContent("SHENYU.COMMON.CALCEL")}
        onOk={this.handleSubmit}
        okButtonProps={{ disabled: this.isSubmitDisabled() }}
        onCancel={onCancel}
      >
        <Form onSubmit={this.handleSubmit} layout="vertical">
          {
            // divide, grpc, websocket plugin
            isDiscovery ? (
              <Tabs
                lazyRender={false}
                keepDOM
                defaultActiveKey="1"
                size="small"
                tabBarExtraContent={operations}
              >
                <TabPane
                  tab={getIntlContent("SHENYU.DISCOVERY.SELECTOR.CONFIG.BASIC")}
                  itemKey="1"
                  key="1"
                >
                  {this.renderBasicConfig()}
                </TabPane>
                <TabPane
                  tab={getIntlContent(
                    "SHENYU.DISCOVERY.SELECTOR.CONFIG.DISCOVERY",
                  )}
                  itemKey="2"
                  key="2"
                >
                  {this.renderDiscoveryConfig()}
                  {this.state.showDiscoveryImportModal && (
                    <DiscoveryLookupModal
                      pluginName={this.props.pluginName}
                      initialType={this.state.selectedDiscoveryValue}
                      title="SHENYU.DISCOVERY.SELECTOR.CONFIG.IMPORT.CONFIRM"
                      onOk={this.handleImportDiscoveryConfig}
                      onCancel={() => {
                        this.setState({ showDiscoveryImportModal: false });
                      }}
                    />
                  )}
                </TabPane>
              </Tabs>
            ) : (
              this.renderBasicConfig()
            )
          }
        </Form>
        <ImportConditionsModal
          requirePath
          visible={this.state.importVisible}
          onCancel={() => this.setState({ importVisible: false })}
          onApply={this.handleImportApply}
        />
      </Modal>
    );
  }
}

export default Form.create()(AddModal);
