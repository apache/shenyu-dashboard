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
import ImportConditionsModal from "./ImportConditionsModal";

function createModal() {
  const onApply = jest.fn();
  const onCancel = jest.fn();
  const component = new ImportConditionsModal({ onApply, onCancel });
  component.setState = (update) => {
    const next =
      typeof update === "function" ? update(component.state) : update;
    component.state = { ...component.state, ...next };
  };
  return { component, onApply, onCancel };
}

it("selects the path and method after parsing", () => {
  const { component } = createModal();
  component.setState({ text: "curl 'https://api.example.com/orders/123'" });
  component.handleParse();
  expect(component.state.selected).toEqual(["path", "method"]);
  expect(component.state.drafts).toHaveLength(3);
});

it("applies only the conditions the user kept selected", () => {
  const { component, onApply } = createModal();
  component.setState({
    text: "curl 'https://api.example.com/orders?tenant=gray'",
  });
  component.handleParse();
  component.handleToggle("query:0", true);
  component.handleApply();
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", paramValue: "/orders" }),
    expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
    expect.objectContaining({ paramType: "query", paramValue: "gray" }),
  ]);
});

it("does not apply when nothing is selected", () => {
  const { component, onApply } = createModal();
  component.setState({ text: "curl https://api.example.com/a" });
  component.handleParse();
  component.handleToggle("path", false);
  component.handleToggle("method", false);
  component.handleApply();
  expect(onApply).not.toHaveBeenCalled();
});

it("warns about repeated query values and applies only the reviewed first value", () => {
  const { component, onApply } = createModal();
  component.setState({ text: "curl 'https://api.example.com/a?id=1&id=2'" });
  component.handleParse();
  expect(component.state.sample.issues).toEqual([
    expect.objectContaining({ code: "REPEATED_QUERY" }),
  ]);
  expect(component.renderIssues()).not.toBeNull();
  expect(component.state.selected).toEqual(["path", "method"]);
  const queries = component.state.drafts.filter(
    (item) => item.condition.paramType === "query",
  );
  expect(queries).toHaveLength(1);
  component.handleToggle(queries[0].key, true);
  component.handleApply();
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", operator: "=" }),
    expect.objectContaining({ paramType: "req_method" }),
    expect.objectContaining({ paramType: "query", paramValue: "1" }),
  ]);
});

it("clears the parsed state on cancel", () => {
  const { component, onCancel } = createModal();
  component.setState({ text: "curl https://api.example.com/a" });
  component.handleParse();
  component.handleCancel();
  expect(onCancel).toHaveBeenCalled();
  expect(component.state.drafts).toEqual([]);
  expect(component.state.text).toBe("");
});

it.each([
  ["--data-raw '@literal'", "POST", null],
  ["-X PATCH --data-raw '@literal'", "PATCH", null],
  ["-X POST -I -X PATCH", "PATCH", "HEAD requests are not supported"],
  [
    "-G -d a=b -X PATCH",
    "PATCH",
    "Sending data as query parameters is not supported",
  ],
  ["--max-time 2 -X PATCH", "PATCH", "Option --max-time is not supported"],
  [
    "--user-agent '-X' --request PATCH",
    "PATCH",
    "Option --user-agent is not supported",
  ],
  [
    "--referer '-X' PATCH -d status=active",
    "POST",
    "Option --referer is not supported",
  ],
  ["-O -X PATCH", "PATCH", "Writing the response to a file is not supported"],
])("imports the method for cURL %s", (options, method, warning) => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: { value: `curl https://api.example.com/a ${options}` },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
  if (warning) {
    expect(screen.getByText(warning)).toBeTruthy();
  } else {
    expect(
      screen.queryByText("This sample is only partly supported"),
    ).toBeNull();
  }
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", paramValue: "/a" }),
    expect.objectContaining({ paramType: "req_method", paramValue: method }),
  ]);
});

it.each([
  ["-I", "HEAD requests are not supported"],
  ["-G -d a=b", "Sending data as query parameters is not supported"],
  ["--data-urlencode '-X' PATCH", "URL-encoded data options are not supported"],
  ["-d @payload.txt", "Option -d reads a local file"],
  ["-X PATCH -o", "Option -o has no value"],
  ["-X POST -X", "Option -X has no value"],
  ["-X ''", 'HTTP method "" is not valid'],
])(
  "keeps the path without guessing a method for cURL %s",
  (options, warning) => {
    const onApply = jest.fn();
    render(
      <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
    );
    fireEvent.change(screen.getByLabelText("Request sample"), {
      target: { value: `curl https://api.example.com/a ${options}` },
    });
    fireEvent.click(screen.getByRole("button", { name: "Parse" }));
    expect(screen.getByText(warning)).toBeTruthy();
    expect(screen.queryByText("HTTP method")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
    expect(onApply).toHaveBeenCalledWith([
      expect.objectContaining({ paramType: "uri", paramValue: "/a" }),
    ]);
  },
);

it.each([
  ["--retry 1 -T local.txt", "--retry"],
  ["--request-target '/b?tenant=new'", "--request-target"],
  ["-dstatus=active", "-dstatus=active"],
  ["--unknown '-X' PATCH", "--unknown"],
  ["-X PATCH -XPOST", "-XPOST"],
])(
  "omits the entire draft when cURL options are unresolved: %s",
  (args, flag) => {
    const onApply = jest.fn();
    render(
      <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
    );
    fireEvent.change(screen.getByLabelText("Request sample"), {
      target: {
        value: `curl 'https://api.example.com/a?tenant=old' -H 'X-Region: east' ${args}`,
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "Parse" }));
    expect(screen.getByText(`Option ${flag} is not supported`)).toBeTruthy();
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
    expect(
      screen.getByRole("button", { name: "Apply selected" }).disabled,
    ).toBe(true);
  },
);

it.each([
  ["--next", "", "GET"],
  ["-:", "-X HEAD", "HEAD"],
])(
  "imports the first cURL transfer before %s",
  (separator, options, method) => {
    const onApply = jest.fn();
    render(
      <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
    );
    fireEvent.change(screen.getByLabelText("Request sample"), {
      target: {
        value: `curl ${options} 'https://api.example.com/a?tenant=first' ${separator} -X PATCH 'https://api.example.com/b?tenant=second'`,
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "Parse" }));
    expect(
      screen.getByText("Only the first cURL transfer can be imported"),
    ).toBeTruthy();
    fireEvent.click(screen.getByText("Query tenant"));
    fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
    expect(onApply).toHaveBeenCalledWith([
      expect.objectContaining({ paramType: "uri", paramValue: "/a" }),
      expect.objectContaining({ paramType: "req_method", paramValue: method }),
      expect.objectContaining({
        paramType: "query",
        paramName: "tenant",
        paramValue: "first",
      }),
    ]);
  },
);

it("does not use a cURL option argument as its request URL", () => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: {
      value:
        "curl --referer https://api.example.com/a --user-agent '-X' PATCH -d status=active",
    },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
  expect(screen.getByText("The request URL cannot be parsed")).toBeTruthy();
  expect(screen.queryByText("Request path")).toBeNull();
  expect(screen.queryByText("HTTP method")).toBeNull();
  expect(screen.getByRole("button", { name: "Apply selected" }).disabled).toBe(
    true,
  );
  expect(onApply).not.toHaveBeenCalled();
});

it.each([
  ["--", "GET"],
  ["-d '--' --", "POST"],
  ["-X PATCH --", "PATCH"],
  ["-T ''", "GET"],
  ["--upload-file '' -d status=active", "POST"],
  ["-T '' -X PATCH", "PATCH"],
])("imports the URL and method with cURL options %s", (options, method) => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: { value: `curl ${options} https://api.example.com/a/` },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
  expect(screen.queryByText("This sample is only partly supported")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", paramValue: "/a/" }),
    expect.objectContaining({ paramType: "req_method", paramValue: method }),
  ]);
});

it.each([
  "https://api.example.com/a/ -T local.txt",
  "--upload-file local.txt https://api.example.com",
  "-Tlocal.txt https://api.example.com/a/",
  "https://api.example.com/a/ -fsST local.txt",
  "-T local.txt -T - https://api.example.com/one/ https://api.example.com/two/",
])("omits the unresolved path when cURL uploads to a directory: %s", (args) => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: { value: `curl ${args}` },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
  expect(
    screen.getByText("cURL appends the file name to this upload URL"),
  ).toBeTruthy();
  expect(screen.queryByText("Request path")).toBeNull();
  expect(screen.queryByText("HTTP method")).toBeNull();
  expect(screen.getByRole("button", { name: "Apply selected" }).disabled).toBe(
    true,
  );
});

it.each([
  ["-sTlocal.txt https://api.example.com/a/remote.txt", "/a/remote.txt"],
  [
    "-T - -T local.txt https://api.example.com/one/ https://api.example.com/two/",
    "/one/",
  ],
])("keeps a known upload path without guessing a method: %s", (args, path) => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: { value: `curl ${args}` },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
  expect(
    screen.getByText("Uploading a local file is not supported"),
  ).toBeTruthy();
  expect(
    screen.queryByText("cURL appends the file name to this upload URL"),
  ).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", paramValue: path }),
  ]);
});

it.each([
  ["'http:/127.0.0.1:18765/a/{x,y}?tenant=first'", "GET"],
  ["-X PATCH 'http:///127.0.0.1:18765/a/[1-2]'", "PATCH"],
  ["-T local.txt 'http:/127.0.0.1:18765/a/remote.txt'", null],
  ["-g -T local.txt 'http:///127.0.0.1:18765/a/[1-2]'", null],
])("omits URL conditions for a noncanonical cURL URL: %s", (args, method) => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: { value: `curl ${args}` },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
  expect(
    screen.getByText(
      "Use http:// or https:// with a host to import URL conditions",
    ),
  ).toBeTruthy();
  expect(screen.queryByText("Request path")).toBeNull();
  expect(screen.queryByText("Request URI host")).toBeNull();
  expect(screen.queryByText("Query tenant")).toBeNull();
  const apply = screen.getByRole("button", { name: "Apply selected" });
  if (method) {
    fireEvent.click(apply);
    expect(onApply).toHaveBeenCalledWith([
      expect.objectContaining({ paramType: "req_method", paramValue: method }),
    ]);
  } else {
    expect(apply.disabled).toBe(true);
    expect(onApply).not.toHaveBeenCalled();
  }
});

it.each([
  ["-sgT local.txt 'http://127.0.0.1:18765/a\\[1-2]?tenant=first'", null],
  ["-g -X PATCH 'http://127.0.0.1:18765/a\\[1-2]'", "PATCH"],
  ['-sgT local.txt "http://127.0.0.1:18765/a\\[1-2]?tenant=first"', null],
  ['-g -X PATCH "http://127.0.0.1:18765/a\\[1-2]"', "PATCH"],
  ["'http://127.0.0.1:18765/orders/%2e/42'", "GET"],
])(
  "omits URL conditions when cURL URL spelling changes: %s",
  (args, method) => {
    const onApply = jest.fn();
    render(
      <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
    );
    fireEvent.change(screen.getByLabelText("Request sample"), {
      target: { value: `curl ${args}` },
    });
    fireEvent.click(screen.getByRole("button", { name: "Parse" }));
    expect(
      screen.getByText(
        "URL conditions are unavailable when the browser changes the request path",
      ),
    ).toBeTruthy();
    expect(screen.queryByText("Request path")).toBeNull();
    expect(screen.queryByText("Request URI host")).toBeNull();
    expect(screen.queryByText("Query tenant")).toBeNull();
    const apply = screen.getByRole("button", { name: "Apply selected" });
    if (method) {
      fireEvent.click(apply);
      expect(onApply).toHaveBeenCalledWith([
        expect.objectContaining({
          paramType: "req_method",
          paramValue: method,
        }),
      ]);
    } else {
      expect(apply.disabled).toBe(true);
      expect(onApply).not.toHaveBeenCalled();
    }
  },
);

it.each(["LOCALHOST", "[0:0:0:0:0:0:0:1]", "localhost", "[::1]"])(
  "applies the exact path and selected query for a URL with host %s",
  (host) => {
    const onApply = jest.fn();
    render(
      <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
    );
    const sample = `curl 'http://${host}:18765/orders/42?tenant=gray'`;
    fireEvent.change(screen.getByLabelText("Request sample"), {
      target: { value: sample },
    });
    fireEvent.click(screen.getByRole("button", { name: "Parse" }));
    const query = screen.getByRole("checkbox", { name: "Query tenant" });
    expect(query.checked).toBe(false);
    const hostChanged = host === "LOCALHOST" || host === "[0:0:0:0:0:0:0:1]";
    if (hostChanged) {
      expect(screen.queryByText("Request URI host")).toBeNull();
      expect(
        screen.getByText(
          "The domain condition is unavailable when the browser changes the URL host",
        ),
      ).toBeTruthy();
    } else {
      expect(screen.getByText("Request URI host")).toBeTruthy();
      expect(
        screen.queryByText(
          "The domain condition is unavailable when the browser changes the URL host",
        ),
      ).toBeNull();
    }
    fireEvent.click(query);
    fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
    expect(onApply).toHaveBeenCalledWith([
      expect.objectContaining({ paramType: "uri", paramValue: "/orders/42" }),
      expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
      expect.objectContaining({
        paramType: "query",
        paramName: "tenant",
        paramValue: "gray",
      }),
    ]);
  },
);

it.each([
  ["-fsST local.txt 'https://api.example.com/a/{one,two}'", null],
  ["-T local.txt -X PATCH 'https://api.example.com/a/[1-2]/name'", "PATCH"],
  ["-g --no-globoff -X PATCH 'https://api.example.com/a/[1-2]'", "PATCH"],
  ["-X PATCH 'https://api.example.com/a?tenant={east,west}'", "PATCH"],
])("does not apply URL fields from a cURL URL glob: %s", (args, method) => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: { value: `curl ${args}` },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
  expect(
    screen.getByText("URL conditions are unavailable for cURL URL globs"),
  ).toBeTruthy();
  expect(screen.queryByText("Request path")).toBeNull();
  expect(screen.queryByText("Request URI host")).toBeNull();
  expect(screen.queryByText("Query tenant")).toBeNull();
  const apply = screen.getByRole("button", { name: "Apply selected" });
  if (method) {
    fireEvent.click(apply);
    expect(onApply).toHaveBeenCalledWith([
      expect.objectContaining({ paramType: "req_method", paramValue: method }),
    ]);
  } else {
    expect(apply.disabled).toBe(true);
    expect(onApply).not.toHaveBeenCalled();
  }
});

it.each([
  ["-g 'http://127.0.0.1:18765/a/[1-2]'", "GET"],
  ["--globoff -X PATCH 'http://127.0.0.1:18765/a/[1-2]'", "PATCH"],
  ["'http://[::1]:18765/a/[]'", "GET"],
])(
  "withholds an unescaped bracket path but keeps the method: %s",
  (args, method) => {
    const onApply = jest.fn();
    render(
      <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
    );
    fireEvent.change(screen.getByLabelText("Request sample"), {
      target: { value: `curl ${args}` },
    });
    fireEvent.click(screen.getByRole("button", { name: "Parse" }));
    fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
    expect(onApply).toHaveBeenCalledWith([
      expect.objectContaining({ paramType: "req_method", paramValue: method }),
    ]);
  },
);

it.each(["/orders/A|B", "/orders/50%off"])(
  "does not apply a raw upload path that is not a URI path: %s",
  (path) => {
    const onApply = jest.fn();
    render(
      <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
    );
    fireEvent.change(screen.getByLabelText("Request sample"), {
      target: { value: `curl -fsST local.txt 'http://127.0.0.1:18765${path}'` },
    });
    fireEvent.click(screen.getByRole("button", { name: "Parse" }));
    const apply = screen.getByRole("button", { name: "Apply selected" });
    fireEvent.click(apply);
    expect(onApply).not.toHaveBeenCalled();
    expect(screen.queryByText("Request path")).toBeNull();
    expect(
      screen.getByText(
        "cURL sends a path that cannot be represented as a URI without percent-encoding",
      ),
    ).toBeTruthy();
  },
);

it.each([
  [
    "--globoff -T local.txt 'https://api.example.com/a/%5B1-2%5D'",
    "/a/%5B1-2%5D",
  ],
  ["-fsSgT local.txt 'https://api.example.com/a/%5B1-2%5D'", "/a/%5B1-2%5D"],
  ["-sgT local.txt 'https://api.example.com/a%5C%5B1-2%5D'", "/a%5C%5B1-2%5D"],
  ['-sgT local.txt "https://api.example.com/a%5C%5B1-2%5D"', "/a%5C%5B1-2%5D"],
  ["-sg -T local.txt 'https://api.example.com/a/%5B1-2%5D'", "/a/%5B1-2%5D"],
  [
    "-T local.txt 'https://api.example.com/a/%7Bone,two%7D'",
    "/a/%7Bone,two%7D",
  ],
  ["-T local.txt 'https://[::1]/a/%5B%5D?names[]=one'", "/a/%5B%5D"],
  ["-T local.txt 'https://api.example.com/a/remote.txt'", "/a/remote.txt"],
  ["-fsST local.txt 'http://127.0.0.1:18765/orders/A%7CB'", "/orders/A%7CB"],
  [
    "-fsST local.txt 'http://127.0.0.1:18765/orders/50%25off'",
    "/orders/50%25off",
  ],
  [
    "-fsST local.txt 'http://127.0.0.1:18765/orders/sku-a.b_~!&()*+,;=:@'",
    "/orders/sku-a.b_~!&()*+,;=:@",
  ],
])("applies the literal upload path for cURL %s", (args, path) => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: { value: `curl ${args}` },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
  expect(
    screen.queryByText("URL conditions are unavailable for cURL URL globs"),
  ).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", paramValue: path }),
  ]);
});

it("does not apply a percent-encoded path for raw braces with --globoff", () => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: {
      value:
        "curl --globoff -T local.txt 'https://api.example.com/a/{one,two}'",
    },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
  expect(
    screen.getByText(
      "URL conditions are unavailable when the browser changes the request path",
    ),
  ).toBeTruthy();
  expect(screen.queryByText("Request path")).toBeNull();
  expect(screen.getByRole("button", { name: "Apply selected" }).disabled).toBe(
    true,
  );
  expect(onApply).not.toHaveBeenCalled();
});

it("parses and reviews repeated values through the Semi modal controls", () => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: { value: "curl 'https://api.example.com/orders/*?id=1&id=2'" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
  expect(screen.getByText("This sample is only partly supported")).toBeTruthy();
  const checkboxes = screen.getAllByRole("checkbox");
  expect(checkboxes.filter((item) => item.checked)).toHaveLength(2);
  fireEvent.click(screen.getByText("Query id"));
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({
      paramType: "uri",
      operator: "=",
      paramValue: "/orders/*",
    }),
    expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
    expect.objectContaining({
      paramType: "query",
      paramName: "id",
      paramValue: "1",
    }),
  ]);
});

it.each([
  ["Api.Example.com:80", "Api.Example.com"],
  ["api.example.com:8443", "api.example.com"],
  ["api-dev.example.com:8443", "api-dev.example.com"],
  ["localhost:8443", "localhost"],
  ["api.example.com.:8443", "api.example.com."],
  ["127.0.0.1:8443", "127.0.0.1"],
  ["[FE80::1%25eth0]:8443", "[FE80::1%25eth0]"],
  ["[2001:db8::10%25eth_0]:445", "[2001:db8::10%25eth_0]"],
  ["[2001:db8::10%abcd0]:445", "[2001:db8::10%abcd0]"],
  ["[2001:db8::10%12]:445", "[2001:db8::10%12]"],
  ["[::ffff:192.0.2.128]:8443", "[::ffff:192.0.2.128]"],
  ["[::ffff:192.000.2.128]:8443", "[::ffff:192.000.2.128]"],
  ["[2001:0DB8:0:0:0:0:0:10]:8443", "[2001:0DB8:0:0:0:0:0:10]"],
  ["api.example.com:0", "api.example.com"],
  ["api.example.com:00065535", "api.example.com"],
  ["[2001:db8::10]:65535", "[2001:db8::10]"],
  ["[2001:db8::10]", "[2001:db8::10]"],
  ["api.example.com", "api.example.com"],
])("imports the domain condition for Host %s", (authority, host) => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: { value: `GET /orders HTTP/1.1\r\nHost: ${authority}\r\n\r\n` },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
  expect(screen.queryByText("This sample is only partly supported")).toBeNull();
  fireEvent.click(screen.getByText("Request URI host"));
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", paramValue: "/orders" }),
    expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
    {
      paramType: "domain",
      operator: "=",
      paramName: "/",
      paramValue: host,
    },
  ]);
});

it.each([
  ...[
    "api.example.com:65536",
    "[2001:db8::10]:65536",
    "api.example.com:123456789012345678901",
    "api.example.com:",
    "api.example.com:+8443",
    "api.example.com:-1",
    "api.example.com:443x",
    "[2001:db8::10]:8443:80",
  ].map((authority) => [authority, "has an invalid port"]),
  ["api_dev.example.com:8443", "is not a supported authority"],
  ["api.example-.com:8443", "is not a supported authority"],
  ["api.123:8443", "is not a supported authority"],
  ["256.0.0.1:8443", "is not a supported authority"],
  ["[db8:xyz]:8443", "is not a supported authority"],
  ["[2001:::db8]:8443", "is not a supported authority"],
  ["[2001:db8::10%eth_0]:445", "is not a supported authority"],
  ["[2001:db8::10%eth0]:445", "is not a supported authority"],
  ["[2001:db8::10%7]:445", "is not a supported authority"],
  ["api.example.com:8443:80", "is not a supported authority"],
  ["2001:db8::10", "is not a supported authority"],
  [":8443", "is not a supported authority"],
])(
  "warns and applies only path and method for Host %s",
  (authority, reason) => {
    const onApply = jest.fn();
    render(
      <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
    );
    fireEvent.change(screen.getByLabelText("Request sample"), {
      target: { value: `GET /orders HTTP/1.1\r\nHost: ${authority}\r\n\r\n` },
    });
    fireEvent.click(screen.getByRole("button", { name: "Parse" }));
    expect(
      screen.getByText(
        `The Host header ${reason}; no domain condition was generated`,
      ),
    ).toBeTruthy();
    expect(screen.queryByText("Request URI host")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
    expect(onApply).toHaveBeenCalledWith([
      expect.objectContaining({ paramType: "uri", paramValue: "/orders" }),
      expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
    ]);
  },
);

it("warns about a different Host header for an absolute request target", () => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: {
      value: [
        "GET https://api.example.com:8443/orders HTTP/1.1",
        "Host: internal.example.com:8443",
      ].join("\r\n"),
    },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
  expect(
    screen.getByText("The Host header differs from the request URL host"),
  ).toBeTruthy();
  fireEvent.click(screen.getByText("Request URI host"));
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith(
    expect.arrayContaining([
      {
        paramType: "domain",
        operator: "=",
        paramName: "/",
        paramValue: "api.example.com",
      },
    ]),
  );
});

it("does not change the Host fallback for an unparseable absolute target", () => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: {
      value: [
        "GET http://api.example.com:65536/orders HTTP/1.1",
        "Host: internal.example.com:8443",
      ].join("\r\n"),
    },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
  expect(screen.getByText("The request URL cannot be parsed")).toBeTruthy();
  fireEvent.click(screen.getByText("Request URI host"));
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
    {
      paramType: "domain",
      operator: "=",
      paramName: "/",
      paramValue: "internal.example.com:8443",
    },
  ]);
});

it("requires reparsing after the request sample changes", () => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  const sample = screen.getByLabelText("Request sample");
  const parse = screen.getByRole("button", { name: "Parse" });
  const apply = screen.getByRole("button", { name: "Apply selected" });

  fireEvent.change(sample, {
    target: { value: "curl 'https://api.example.com/old?id=1&id=2'" },
  });
  fireEvent.click(parse);
  fireEvent.click(screen.getByText("Query id"));
  expect(apply.disabled).toBe(false);
  expect(screen.getByText("This sample is only partly supported")).toBeTruthy();

  fireEvent.change(sample, {
    target: { value: "curl -X POST https://api.example.com/new" },
  });
  fireEvent.click(apply);
  expect(onApply).not.toHaveBeenCalled();
  expect(apply.disabled).toBe(true);
  expect(screen.queryByText("This sample is only partly supported")).toBeNull();
  expect(screen.queryAllByRole("checkbox")).toHaveLength(0);

  fireEvent.click(parse);
  fireEvent.click(apply);
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", paramValue: "/new" }),
    expect.objectContaining({ paramType: "req_method", paramValue: "POST" }),
  ]);
});
