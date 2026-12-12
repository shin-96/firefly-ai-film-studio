# Firefly browser assistant

Kiểm tra trên Windows ngày 12/12/2026. Studio chuyển một phân cảnh vào hàng đợi cục bộ. Bảng tiện ích nhận prompt, thiết lập và ảnh tham chiếu đã duyệt. Người dùng kiểm tra biểu mẫu trên Firefly, quyết định tạo và xác nhận tệp tải về thuộc lượt nào.

## Cài đặt và ghép đôi

1. Khởi động Studio bằng `.\start.ps1` ở thư mục dự án. Mở `http://127.0.0.1:8765`. Máy cần FFmpeg và FFprobe trên PATH để nhập và xem trước video.
2. Chạy `pnpm --filter @firefly/extension build`. Mở `chrome://extensions`, bật **Chế độ dành cho nhà phát triển**, chọn **Tải tiện ích đã giải nén** và chọn `apps/extension/dist`. Nếu nhận bản ZIP, giải nén và chọn thư mục chứa `manifest.json`. Khi nâng cấp bản cũ, bấm **Tải lại** trên thẻ tiện ích rồi mở lại bảng bên.
3. Trong **Cài đặt** của Studio, chọn **Tạo mã ghép đôi**. Nhập mã trong bảng tiện ích trong vòng 120 giây. Mã dùng một lần. Kết nối được giữ trong phiên Chrome.
4. Trong bảng tiện ích, chọn **Cấp quyền trên firefly.adobe.com** và duyệt hộp thoại của Chrome. Quyền này chỉ áp dụng cho trang Firefly. Bạn vẫn có thể sao chép và dán prompt thủ công.
5. Giữ bảng tiện ích mở. Chọn phân cảnh trong Studio, chọn không gian **Tạo ảnh** hoặc **Tạo video** tương ứng rồi bấm **Gửi sang Firefly** trong không gian tạo tương ứng. Nút trong phần chi tiết của storyboard chuẩn bị video. Nếu Studio báo đã lưu lượt khi tiện ích đang đóng, mở bảng để nhận lại.
6. Đối chiếu mã cảnh, loại tác vụ, phiên bản, mô hình và credit ước tính. Với video, kiểm tra riêng thời lượng dựng và thời lượng mô hình hỗ trợ. Bấm **Xác nhận điền prompt và thiết lập**. Thao tác này có thể thay nội dung đang có trong ô Prompt. Bảng liệt kê các giá trị cần chọn thủ công. Với ảnh tham chiếu, lưu ảnh đã duyệt rồi chọn tệp trong Firefly. Kiểm tra giá hiển thị bởi Adobe trước khi tự bấm **Tạo**.
7. Tải kết quả từ Firefly. Trong **Hàng đợi** của Studio, chọn **Nhập kết quả Firefly** ở đúng lượt. Chọn tệp mới hoặc tài sản đã có. Đối chiếu mã cảnh và ảnh thu nhỏ. Nhập credit thực tế nếu biết, để trống nếu chưa biết, rồi xác nhận. Kết quả chuyển sang chờ duyệt ảnh hoặc video. Lượt gửi tiếp theo sau khi kết thúc có số phiên bản mới.
8. Để theo dõi thư mục tải về, mở **Thư viện → Thư mục nhận kết quả** và chọn thư mục bằng hộp thoại hệ điều hành. Trong lúc bảng thư mục mở, Studio làm mới danh sách mỗi 5 giây. Chọn đúng cảnh và tệp, sau đó liên kết tài sản với lượt ở **Hàng đợi**.

## Kiểm tra kết nối

| Dấu hiệu | Cách kiểm tra |
|---|---|
| Studio, tiện ích đã kết nối | Mở bảng bên sau khi ghép đôi. Trong Cài đặt của Studio, trạng thái phải chuyển sang **Tiện ích đã kết nối**. Bảng hỏi Studio mỗi 3,5 giây. Sau 20 giây thiếu tín hiệu, Studio báo cần mở bảng. |
| Tab Firefly, trang sẵn sàng, biểu mẫu | Mở **Chẩn đoán kết nối Firefly** từ tiện ích. Chọn trang ảnh hoặc video rồi **Kiểm tra biểu mẫu** khi trang đã tải. Kiểm tra quyền trang nếu không thấy tab. Nếu có nhiều tab cùng loại, dùng tab đang hoạt động hoặc đóng bớt tab. |
| Trường được nhận diện | Trang chẩn đoán liệt kê mô hình và các thiết lập đang thấy. Nút điền chỉ hoạt động khi xác định được một ô Prompt phù hợp. Đăng nhập, xử lý hộp thoại hoặc chọn lại trang nếu biểu mẫu chưa xuất hiện. |
| Chờ người dùng | Kiểm tra hàng đợi và bảng bên. Tác vụ có thể cần duyệt cấu hình, giá hoặc phụ thuộc tại Studio. Biên nhận điền prompt chỉ ghi nhận thao tác trên biểu mẫu. |
| Kết quả sẵn sàng để nhập | Chọn tệp trong hộp thoại của đúng lượt. Kiểm tra ảnh thu nhỏ trước khi xác nhận. Nếu tệp vừa tải dở, đợi tải xong và chọn lại. |
| Mất kết nối | Khởi động lại Studio ở cổng 8765, giữ bảng mở để kết nối lại. Khi mã bị thu hồi hoặc đổi phiên Chrome, tạo mã mới. Có thể ngắt từ bảng tiện ích hoặc **Thu hồi kết nối** trong Studio. |

## Capability matrix

| Status | Capability and evidence |
|---|---|
| Implemented and tested | Unpacked Chromium MV3 panel pairs with the real localhost API. Sending a selected Studio shot persists an idempotent handoff. The panel reads its prompt, model, settings, estimate and warnings. Duplicate sends reuse the open take. The backend issues signed previews for approved reference images on the handoff. Revocation denies further reads. |
| Implemented and tested | The worker opens or focuses the requested generation route. Its isolated content script reads visible, semantically named controls, including controls in open shadow roots. A signed-out live check exercised both public image and video pages with a synthetic prompt. See the evidence below for specific controls. |
| Implemented and tested | File import validates media, associates it with the chosen shot, deduplicates by content and shot, and generates a JPEG preview. The queue records an imported result and optional actual credits. A portable project or copied file alone cannot prove Adobe generated it. |
| Implemented but not tested against live Firefly | Vietnamese labels, account-specific model menus, audio switching and layouts outside the observed public English forms. A deterministic Chromium test covers Vietnamese native controls and ambiguous prompt fields. Available controls depend on Adobe's model and account. |
| Requires user interaction | Pairing, optional Chrome host permission, opening the panel, approval before filling fields, reference upload, sign-in, review of model and cost, generation, download and confirming the correct shot and actual credits. |
| Unsupported | Reading Adobe credentials or cookies, inspecting private traffic, claiming provider submission from a local click, or inferring account balance from the registry. Custom controls without an unambiguous visible match have a manual fallback. |
| Not implemented | An authorized Firefly Services submission adapter, Adobe job reconciliation, account credit retrieval, unattended generation, automatic remote download and a download-folder watcher running with Studio closed. |

## Architecture and authorization

The existing manual provider and queue own preparation and result history. The service worker accepts typed messages from extension pages. The optional site permission covers only `https://firefly.adobe.com/*`. Programmatic script injection is limited to the top-level image or video generation route. The content script receives the requested fields, with no Studio credential or reference bytes. The extension requests no cookie, downloads or unrestricted tabs permission. The pairing credential is separate from the Studio bearer token and remains in Chrome session storage. Task preparation receipts leave generation status and recorded credits unchanged.

The fields come from Adobe's user-facing workflow and inspection of the live accessibility tree. Adobe documents model-dependent settings and reference flows. Chrome requires host permission for this injection and supports requesting optional access after a user gesture. [Adobe video generation guide](https://helpx.adobe.com/firefly/web/work-with-audio-and-video/work-with-video/generate-videos-using-text-prompts.html) · [Chrome scripting](https://developer.chrome.com/docs/extensions/reference/api/scripting) · [Chrome optional permissions](https://developer.chrome.com/docs/extensions/reference/api/permissions)

Adobe's terms restrict data mining and interference with its services. This integration works with visible form controls for the requested shot. It makes no claim of Adobe certification or account entitlement. Programmatic paid generation would require separate work against a documented API with appropriate access. [Adobe General Terms](https://www.adobe.com/legal/terms.html) · [Adobe Generative AI terms](https://www.adobe.com/cc-shared/assets/pdf/legal/servicetou/adobe-generative-ai-product-specific-terms-en-us-20260423.pdf) · [Firefly Services API](https://developer.adobe.com/firefly-services/docs/firefly-api/)

## Verification

The repository includes backend integration tests in `tests/test_firefly_assistant.py`, unpacked-extension and Studio tests in `apps/web/e2e/extension.spec.ts`, and a local Vietnamese form fixture in `apps/web/e2e/firefly-form.spec.ts`.

Run `pnpm test:e2e` for isolated local browser coverage. For a separate network-dependent live smoke test, build the extension and run `node apps/web/scripts/check-live-firefly.mjs`. Accept Chrome's site permission in the temporary profile. For headless runs, `--pregrant` promotes the same optional Adobe origin to a required permission in a disposable copy of the manifest. It uses the built worker and content script. This tests post-grant behavior independently of the native permission dialog. The smoke test fills synthetic text and closes its test tabs.



### Live browser observations, 12 December 2026

| Public page | Actual observations in fresh, signed-out Chromium |
|---|---|
| Generate images | Detected the Prompt textbox, Firefly Image 3 and Square (1:1). The built worker filled a synthetic prompt. An independent browser locator read back the exact text. The existing model selection matched. |
| Generate video | Initially read Veo 3.1 Lite, 720p, Widescreen (16:9), 8 seconds and a blank Seed. The worker selected Veo 3.1, Vertical (9:16), 1080p and 4 seconds, filled Seed 42 and the synthetic prompt. A separate inspection read back each setting. Playwright independently checked the prompt and seed textboxes. |
| Account and generation | The public English pages were reachable. No sign-in, Generate click, generation history read, provider download or Adobe credit transaction took place. The imported media in the local integration tests was a real, locally generated fixture. |

The live run used the pre-granted test profile described above. In the shipping manifest the Adobe host remains optional. Adobe can change a page or gate controls by plan, locale or model. Re-run diagnostics on the user's actual page when a selection is unavailable.

### Final local regression run

55 backend tests, 7 frontend unit tests, 1 extension unit test and 10 Playwright workflows passed. Ruff, ESLint, TypeScript checks and the production build passed. The browser suite exercised pairing, reconnection, permission fallback, explicit form approval, the preparation receipt, saving an approved reference, importing a real video, thumbnail review, shot association and revocation. One earlier run reached the 45-second test deadline during concurrent rendering. After allowing 90 seconds for the two-browser media workflow, the entire suite passed in 1.5 minutes.

The 11 files in `dist/firefly-assistant.zip` were compared byte-for-byte with the production extension build. The restarted loopback Studio served HTTP 200 and exposed the Firefly transfer endpoint.
