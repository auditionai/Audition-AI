# API & DATABASE MAP — AUDITION-AI

> Sơ đồ kết nối giữa Frontend (`services/*`), Edge/Serverless API (`/api/*`), Cloudflare Workers & Queues và Supabase PostgreSQL (`public` schema).

---

## 1. Hợp Đồng API Chính (`/api/*`)

Tất cả endpoint sử dụng `Authorization: Bearer <supabase_jwt>` và `X-Audition-Device-Key: <uuid>` (lấy từ `getSupabaseAuthHeader()`).

### A. Auth, Profile & Check-in
| Endpoint | Method | Service gọi | Chức năng & RPC/Bảng liên quan |
|---|---|---|---|
| `/api/ensure-user-profile` | `POST` | `economyService` | Đồng bộ/khởi tạo `public.users` |
| `/api/checkin-reward` | `POST` | `economyService` | Điểm danh (+5 Vcoin), kiểm tra `user_browser_keys`, `daily_check_ins`, `apply_balance_transaction` |
| `/api/supabase-health` | `GET` | `supabaseClient` | Kiểm tra kết nối Supabase |
| `/api/grok-health` | `POST` | `geminiService` | Kiểm tra Claude/OpenAI-compatible gateway |

### B. Tạo Ảnh, Video, Motion & Direct Edit
| Endpoint | Method | Service gọi | Chức năng & Queue/Provider |
|---|---|---|---|
| `/api/queue-submit` | `POST` | `serverQueueService` | Validate giá (`model_pricing`), trừ Vcoin (`server_enqueue_generated_job`), đẩy CF Queue Router (`gpti2` / `tst`) |
| `/api/queue-tick` | `POST` | `serverQueueService` | Đánh thức worker xử lý queue |
| `/api/direct-image-edit` | `GET`/`POST` | `directImageEditService` | Chạy chỉnh sửa trực tiếp (`magic_editor_pro`, `remove_bg_pro`, `sharpen_upscale`) qua `gpt-image-2` |
| `/api/cancel-generation-job` | `POST` | `storageService` | Xem trước hoàn tiền (`preview`) & hủy job (`cancel`) qua `cancel_user_generated_job` |
| `/api/tst-models`, `/api/tst-models-pricing` | `GET` | `tstCatalog` | Lấy danh sách model & bảng giá live từ Trạm Sáng Tạo |
| `/api/provider-catalog` | `GET` | `providerCatalog` | Trả cấu hình catalog provider |
| `/api/grok-style-analysis` | `POST` | `geminiService` | Phân tích ảnh style mẫu thành trigger prompt |
| `/api/review-character-image` | `POST` | `characterImageReviewService` | Kiểm tra chất lượng ảnh nhân vật bằng Vision AI |
| `/api/video-script-submit`, `/api/video-script-status` | `POST`/`GET` | `videoScriptDirectorService` | Tạo kịch bản video đa cảnh qua `video_script_jobs` & Claude |

### C. Storage, Gallery & Download
| Endpoint | Method | Service gọi | Chức năng |
|---|---|---|---|
| `/api/storage-upload-url` | `GET`/`POST` | `storageService` | Cấp signed URL upload R2 (`cloudflare_upload_tokens` hoặc S3 presigned) |
| `/api/storage-upload` | `PUT` | `storageService` | Upload trực tiếp lên R2 qua CF Worker |
| `/api/gallery-images` | `GET` | `storageService` | Lấy danh sách tác phẩm nhẹ (`get_user_gallery_images_lightweight`, cache 10s/30s) |
| `/api/storage-delete` | `POST` | `storageService` | Xóa file trên R2 & `generated_images` |
| `/api/download-proxy` | `GET` | `downloadService` | Proxy tải ảnh/video an toàn chống SSRF |

### D. Thanh Toán SePay, Giftcode & Dance Video
| Endpoint | Method | Service gọi | Chức năng |
|---|---|---|---|
| `/api/create-topup-payment` | `POST` | `economyService` | Tạo `payment_transactions`, giữ chỗ `topup_giftcode`, trả URL `/api/sepay-checkout` |
| `/api/sepay-checkout` | `GET` | Browser redirect | Render form auto-POST sang cổng SePay |
| `/api/sepay-ipn` | `POST` | SePay Webhook | Xác thực `X-Secret-Key`, cộng Vcoin qua `settle_payment_transaction_by_order_code` |
| `/api/sepay-sync-transaction` | `GET` | `serverQueueService` | Đối soát thủ công trạng thái giao dịch SePay |
| `/api/topup-giftcodes` | `GET` | `economyService` | Lấy danh sách giftcode giảm giá nạp tiền khả dụng |
| `/api/redeem-giftcode` | `POST` | `economyService` | Đổi giftcode thưởng Vcoin, ghi nhận `gift_code_usages` & chấm điểm rủi ro IP/thiết bị |
| `/api/dance-video-order` | `POST` | `danceVideoService` | Đặt đơn làm video nhảy AI (`create_dance_video_order` + Telegram notify) |

### E. Admin Operations (`/api/admin-*`)
- `/api/admin-queue-jobs`, `/api/admin-queue-job-detail`, `/api/admin-queue-health-report`, `/api/queue-reconcile`, `/api/force-rescue-failed-jobs`, `/api/admin-stop-queue-job`, `/api/admin-retry-queue-job`, `/api/admin-update-queue-job-note`
- `/api/admin-model-pricing`, `/api/admin-user-history`, `/api/admin-giftcode-action`, `/api/admin-account-lock`, `/api/admin-reset-user-password`, `/api/admin-dance-video`, `/api/admin-r2-cleanup`

### F. Edge Config & Analytics
- `/api/edge-config?key=...` (KV cache cho `model_pricing`, `credit_packages`, `promotions`, `style_presets`)
- `/api/analytics/visit` (`POST`), `/api/analytics/summary` (`GET`) -> Cloudflare D1 `app_visits`

---

## 2. Cơ Sở Dữ Liệu Supabase PostgreSQL (`public`)

### Bảng Chính
- **Người dùng & Bảo mật**: `users`, `user_browser_keys`, `account_lock_events`
- **AI Queue & Media**: `generated_images`, `generation_terminal_events` (Realtime), `video_script_jobs`, `cloudflare_upload_tokens`, `dance_video_templates`, `dance_video_jobs`
- **Kinh tế & Thanh toán**: `vcoin_transactions`, `payment_transactions`, `credit_packages`, `promotions`, `model_pricing`, `gift_codes`, `gift_code_usages`, `topup_gift_code_usages`, `daily_check_ins`, `milestone_claims`
- **Cấu hình & Thư viện**: `system_settings`, `api_keys`, `style_presets`, `app_visits`, `prompt_library_sample_stats`, `prompt_library_sample_uses`, `prompt_library_search_sample_stats`
- **Database phụ (`caulenhauClient`)**: `images`, `image_categories` (lưu kho Prompt Mẫu).

### Nguyên Tắc Bảo Toàn
1. **Không sửa schema, bảng, view, trigger hay RPC**.
2. **Không gọi trực tiếp RPC bị khóa `service_role`** từ frontend; luôn đi qua `services/*` hiện có.
3. **Không ghi đè dữ liệu thật** khi kiểm thử (chỉ thao tác đọc hoặc luồng kiểm thử an toàn).
