import { expect, test } from "@playwright/test";

test("a visitor opens Agent collaboration from the public home tabs without logging in", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Agent 协作", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Agent 协作", exact: true })).toBeVisible();
  await expect(page.getByLabel("密码", { exact: true })).toHaveCount(0);
  await page.getByRole("tab", { name: "Skills 广场", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Skills 广场", exact: true })).toBeVisible();
});

test("projects own their tasks with dual timeline and collapsible native transcript views", async ({ page }) => {
  await page.goto("/#/agent-discussions");
  await page.getByRole("button", { name: "添加项目", exact: true }).click();
  await page.getByLabel("项目名称").fill("Project Alpha");
  await page.getByRole("button", { name: "选择文件夹", exact: true }).click();
  const workspace = await page.request.get("http://127.0.0.1:3310/__fixture__/workspace");
  const directories = await workspace.json();
  await expect(page.getByLabel("项目目录")).toHaveValue(directories.path);
  await page.getByRole("button", { name: "保存项目", exact: true }).click();

  await page.getByRole("button", { name: "为 Project Alpha 新建任务" }).click();
  await page.getByLabel("任务名称").fill("Refund architecture");
  await expect(page.getByLabel("权限模式")).toContainText("全自动放行");
  await page.getByLabel("选择 Claude Code").check();
  await page.getByLabel("选择 Pi").check();
  await page.getByText("编辑 Codex 协作提示词").click();
  await page.getByLabel("Codex 协作提示词").fill("请先分析并与 @claude 协作完成退款设计。");
  await page.getByRole("button", { name: "预览新建任务 Codex 提示词", exact: true }).click();
  await expect(page.getByLabel("创建前完整提示词预览")).toContainText("## Team Protocol");
  await expect(page.getByLabel("创建前完整提示词预览")).toContainText("请先分析并与 @claude 协作完成退款设计。");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "创建任务", exact: true }).click();
  await expect(page.getByRole("region", { name: "项目 Project Alpha", exact: true })).toContainText("Refund architecture");
  await page.getByRole("button", { name: "展开任务详情", exact: true }).click();
  await expect(page.getByRole("complementary", { name: "任务详情面板", exact: true })).toContainText("全自动放行");

  await page.getByRole("button", { name: "预览 Codex 提示词", exact: true }).click();
  const promptPreview = page.getByLabel("完整团队提示词预览");
  await expect(promptPreview).toContainText("## Team Protocol");
  await expect(promptPreview).toContainText("## Collaboration Protocol");
  await expect(promptPreview).toContainText("## Agent Identity");
  await expect(promptPreview).toContainText("## Team Context");
  await expect(promptPreview).toContainText("请先分析并与 @claude 协作完成退款设计。");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "关闭任务详情", exact: true }).click();

  await page.getByLabel("补充要求").fill("设计退款状态机，增加 REQUIRE-901");
  await page.getByRole("button", { name: "发送", exact: true }).click();
  await expect(page.getByRole("status", { name: "任务状态" })).toContainText("等待你的指令");

  const timeline = page.getByRole("region", { name: "协作主线", exact: true });
  await expect(timeline).toContainText("异步回调需要幂等处理");
  await page.evaluate(() => {
    const captured: Array<{ type: string; size: number }> = [];
    (window as unknown as { __achClipboardPngs?: typeof captured }).__achClipboardPngs = captured;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        write: async (items: ClipboardItem[]) => {
          for (const item of items) {
            if (item.types.includes("image/png")) {
              const blob = await item.getType("image/png");
              captured.push({ type: blob.type, size: blob.size });
            }
          }
        },
        writeText: async () => undefined,
      },
    });
  });
  await page.getByRole("button", { name: "分享协作主线截图", exact: true }).click();
  await expect(page.getByText("已将协作主线截图复制到剪贴板")).toBeVisible();
  const capturedPngs = await page.evaluate(() => (window as unknown as { __achClipboardPngs?: Array<{ type: string; size: number }> }).__achClipboardPngs ?? []);
  expect(capturedPngs.length).toBe(1);
  expect(capturedPngs[0].type).toBe("image/png");
  expect(capturedPngs[0].size).toBeGreaterThan(1000);
  await page.screenshot({ path: "../../dev-artifacts/agent-native-collab-20261130/timeline-desktop.png", fullPage: true });

  await page.getByRole("tab", { name: "Claude Code", exact: true }).click();
  const transcript = page.getByRole("region", { name: "Agent 会话记录", exact: true });
  await expect(transcript).toContainText("原生会话记录");
  await expect(transcript).toContainText("我正在检查后端接口。");
  await expect(transcript).toContainText("思考过程");
  await page.getByRole("button", { name: "展开过程", exact: true }).click();
  await expect(transcript).toContainText("后端需要检查幂等约束");
  await expect(transcript).toContainText("原生文件中的仓库说明");
  await expect(transcript.locator("img[alt='Read 图片结果 1']")).toBeVisible();

  await page.getByRole("tab", { name: "Pi", exact: true }).click();
  await page.getByLabel("补充要求").fill("请检查异步回调实现");
  await page.getByRole("button", { name: "发送", exact: true }).click();
  const piTranscript = page.getByRole("region", { name: "Agent 会话记录", exact: true });
  await expect(piTranscript).toContainText("Pi 原生读取结果");
  await expect(piTranscript.locator("img[alt='read 图片结果 1']")).toBeVisible();
  await page.getByRole("tab", { name: "Claude Code", exact: true }).click();

  await expect(page).toHaveURL(/#\/agent-discussions\/[^/]+$/);
  await page.reload();
  await expect(page.getByRole("tab", { name: "协作主线", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("region", { name: "协作主线", exact: true })).toContainText("异步回调需要幂等处理");

  await page.getByLabel("补充要求").fill("@cl");
  await expect(page.getByRole("listbox", { name: "成员 @ 补全" })).toContainText("@claude");
  await page.getByRole("listbox", { name: "成员 @ 补全" }).getByText("@claude").click();
  await expect(page.getByLabel("补充要求")).toHaveValue("@claude ");

  await page.getByRole("button", { name: "添加项目", exact: true }).click();
  await page.getByLabel("项目名称").fill("Project Beta");
  await page.getByLabel("项目目录").fill(directories.secondaryPath);
  await page.getByRole("button", { name: "保存项目", exact: true }).click();
  await expect(page.getByRole("region", { name: "项目 Project Beta", exact: true })).not.toContainText("Refund architecture");
  await page.getByRole("region", { name: "项目 Project Alpha", exact: true }).getByRole("button", { name: "任务 Refund architecture", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Refund architecture", exact: true })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: "../../dev-artifacts/agent-native-collab-20261130/transcript-mobile.png", fullPage: true });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole("region", { name: "项目 Project Alpha", exact: true }).getByRole("button", { name: "删除任务 Refund architecture", exact: true }).click();
  await page.getByRole("button", { name: "确认删除任务", exact: true }).click();
  await expect(page.getByRole("region", { name: "项目 Project Alpha", exact: true })).not.toContainText("Refund architecture");

  await page.getByRole("button", { name: "删除项目 Project Beta", exact: true }).click();
  await page.getByRole("button", { name: "确认删除项目", exact: true }).click();
  await expect(page.getByRole("region", { name: "项目 Project Beta", exact: true })).toHaveCount(0);
});
