import { defineCloudflareConfig } from '@opennextjs/cloudflare';

// ADR-003：本项目全部页面为 force-dynamic，无 ISR 依赖，暂不挂载 R2 增量缓存
export default defineCloudflareConfig();
