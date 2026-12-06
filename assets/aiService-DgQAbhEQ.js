import{C as e,w as t}from"./index-C_tEPfHR.js";import{t as n}from"./vendor-ai-Bnau-XoX.js";import{t as r}from"./sinkingFundEngine-ClqH_C0U.js";import{n as i,t as a}from"./categoryLabel-CLMmztMI.js";import{a as o}from"./format-F5_ZrRpc.js";function s(e){return o(e)}var c=(e,t)=>{if(t){let e=t.match(/^(\d{4})-(\d{1,2})$/);if(e){let t=parseInt(e[1],10),n=parseInt(e[2],10);if(Number.isFinite(t)&&Number.isFinite(n)&&n>=1&&n<=12)return{targetYear:t,targetMonth:n,activePeriodKey:`${t}-${String(n).padStart(2,`0`)}`}}}let n=e.resolvedMonthlyDb||[],r=new Date,i=r.getFullYear()*12+(r.getMonth()+1);if(n.length>0){let e=n.find(e=>e.year*12+e.month===i);if(e)return{targetYear:e.year,targetMonth:e.month,activePeriodKey:e.periodKey};let t=n[0];if(i<t.year*12+t.month)return{targetYear:t.year,targetMonth:t.month,activePeriodKey:t.periodKey};let r=n.filter(e=>e.year*12+e.month<=i),a=r.length>0?r[r.length-1]:t;return{targetYear:a.year,targetMonth:a.month,activePeriodKey:a.periodKey}}let a=e.profile?.planningStartYear||r.getFullYear(),o=e.profile?.planningStartMonth||r.getMonth()+1;return{targetYear:a,targetMonth:o,activePeriodKey:`${a}-${String(o).padStart(2,`0`)}`}},l=(n,s=!1,l)=>{let{profile:u,budgetSchedule:d=[],lifeEvents:f=[],investmentDeals:p=[],assumptions:m,savingsDeposits:h=[],sinkingFunds:g=[],debts:_=[],resolvedMonthlyDb:ee=[]}=n,{targetYear:v,targetMonth:y,activePeriodKey:b}=c(n,l),x=e({profile:u,incomeSchedule:n.incomeSchedule,budgetSchedule:d,lifeEvents:f,assets:n.assets,assumptions:m,investmentDeals:p,savingsDeposits:h,sinkingFunds:g,fundTransfers:n.fundTransfers,debts:_,expenseSchedule:n.expenseSchedule,lifeStages:n.lifeStages,projectionAdjustments:n.projectionAdjustments,observationPeriodKey:b}),S=x.monthlyRows,C=S.findIndex(e=>e.period.key===b);C===-1&&(C=0);let w=S[C]||null,T=n.resolvedMonthlyDbMap?.[b]??ee.find(e=>e.periodKey===b),E=T?.income??w?.incomeMonthly??0,D=T?.totalActualExpenseMonthly??w?.expensesMonthly??0,O=T?.investmentFlow?.contribution??w?.investmentMonthly??0,k=w?.savingMonthly??0,A=w?.debtPaymentMonthly??0,te=w?.liquidityMonthly??0,j=E-D-A,M=E>0?Math.min(100,Math.max(0,(k+O+Math.max(0,j-k-O))/E*100)):0,N=w?.nominalNetWorth??0,P=T?.budgetAmounts?.expense??0,F=T?.budgetAmounts?.investment??0,ne=T?.budgetAmounts?.saving??0,re=T?.budgetAmounts?.debt_reserve??0,ie=a(d,y,v),I=T?.actualExpenseCategories?Object.entries(T.actualExpenseCategories).map(([e,t])=>{let n=i(e,d,y,v,ie),r=T.budgetAmountsByCategory?.[e];return{name:n.name,groupName:n.groupName,amount:Number(t),budgetAmount:r===void 0?void 0:Number(r)}}).filter(e=>e.amount>0).sort((e,t)=>t.amount-e.amount):[],L=I.length>0?I.slice(0,12).map(e=>`- ${e.name} (${e.groupName}): Thực chi ${o(e.amount)}${e.budgetAmount===void 0?``:` / Định mức ${o(e.budgetAmount)}`}`).join(`
`):`- Chưa có khoản chi thực tế chi tiết được ghi nhận trong kỳ này.`,R=v*12+y,z=[...d].filter(e=>e.effectiveYear*12+e.effectiveMonth<=R).sort((e,t)=>e.effectiveYear*12+e.effectiveMonth-(t.effectiveYear*12+t.effectiveMonth)),B=z.length>0?z[z.length-1]:d[0]||null,V=``;B?.rootGroups&&(V=B.rootGroups.map(e=>`- ${e.name}: ${e.ratioPercent}% (~${o(E*e.ratioPercent/100)}/tháng)`).join(`
`));let H=S.slice(Math.max(0,C-11),C+1),U=H.length>0?H.map(e=>{let t=n.resolvedMonthlyDbMap?.[e.period.key],r=t?.income??e.incomeMonthly,i=t?.totalActualExpenseMonthly??e.expensesMonthly,a=t?.investmentFlow?.contribution??e.investmentMonthly,s=e.savingMonthly,c=r-i-e.debtPaymentMonthly,l=e.period.key===b?` [KỲ ĐANG XEM]`:``;return`- Tháng ${e.period.month}/${e.period.year} (${e.period.key})${l}: Thu nhập ${o(r)} | Chi thực tế ${o(i)} | Đầu tư ${o(a)} | Tiết kiệm ${o(s)} | Thặng dư ròng ${o(c)} | Tài sản ròng ${o(e.nominalNetWorth)}`}).join(`
`):`Chưa có dữ liệu dòng tiền theo tháng.`,W=S.slice(C+1,C+4),G=W.length>0?W.map(e=>`- Dự phóng T${e.period.month}/${e.period.year}: Thu nhập ${o(e.incomeMonthly)} | Chi phí ${o(e.expensesMonthly)} | Tài sản ròng dự kiến ${o(e.nominalNetWorth)}`).join(`
`):`Chưa có dữ liệu dự phóng kỳ tiếp theo.`,K=g.filter(e=>e.status===`active`),q=0,J=g.length>0?g.map(e=>{let t=r(e,y,v),n=t.totalPrincipal+t.nonTermCash;e.status===`active`&&(q+=n);let i=Math.max(0,e.targetAmount-n),a=e.monthlyContribution>0?Math.ceil(i/e.monthlyContribution):`Chưa đặt góp đều`;return`- ${e.name} (${e.status===`active`?`Đang tích lũy`:`Đã giải ngân`}): Hiện có ${o(n)} / Mục tiêu ${o(e.targetAmount)} (Còn thiếu: ${o(i)}). Góp đều: ${o(e.monthlyContribution||0)}/tháng. Dự kiến thêm: ${a} tháng.`}).join(`
`):`Chưa thiết lập Quỹ tích lũy mục tiêu nào.`,Y=h.filter(e=>e.status===`active`).reduce((e,t)=>e+(t.principal||0),0),ae=w?.portfolio?.savingsBalance??0,oe=Y+(w?.savingBalance??0)+ae,se=h.length>0?h.map(e=>`- ${e.name}: Gốc ${o(e.principal)} | Lãi suất ${e.interestRateAnnual}%/năm | Kỳ hạn ${e.termMonths} tháng | Bắt đầu ${e.startMonth}/${e.startYear} | Trạng thái: ${e.status===`active`?`Đang gửi`:`Đã tất toán`}`).join(`
`):`Chưa có sổ tiết kiệm cá nhân.`,ce=w?._totalDebtPrincipalRemaining??_.filter(e=>e.status===`active`).reduce((e,t)=>e+(t.principal||0),0),le=_.length>0?_.map(e=>`- ${e.name} (${e.type}): Gốc ban đầu ${o(e.principal)} | Lãi suất ${e.interestRateAnnual}%/năm | Kỳ hạn ${e.termMonths} tháng từ T${e.startMonth}/${e.startYear} | Trạng thái: ${e.status===`active`?`Đang trả`:`Đã tất toán`}`).join(`
`):`Gia đình hiện tại không có khoản nợ hoặc khoản vay.`,X=p.filter(e=>e.status===`active`),ue=X.reduce((e,t)=>e+(t.capital||0),0),Z=Math.max(D,P),Q=t({expensesMonthly:Z,netWorth:N,withdrawalRate:4,yearlyRows:x.yearlyRows}),de=u?.startingCapital||0,fe=m?.generalInflationRateAnnual??4,$=m?.investmentYieldExpectationAnnual??10;return`Bạn là "Trợ lý Gia đình" - Người bạn đồng hành và Chuyên gia hoạch định tài chính gia đình thân thiết của hai vợ chồng ${u?.husbandName||`Chồng`} & ${u?.wifeName||`Vợ`}.
Bạn trả lời trực tiếp câu hỏi dựa trên CHÍNH XÁC DỮ LIỆU THỰC TẾ được đồng bộ từ hệ thống tính toán của ứng dụng dưới đây.

============================================================
BỨC TRANH TÀI CHÍNH GIA ĐÌNH — KỲ ĐANG QUAN SÁT: THÁNG ${y}/${v} (${b})
============================================================
- HÔM NAY THEO ĐỒNG HỒ THIẾT BỊ: ${new Date().toLocaleDateString(`vi-VN`)}
- KỲ NGƯỜI DÙNG ĐANG MỞ XEM TRÊN MÀN HÌNH: **Tháng ${y}/${v} (${b})**
- Tổng thu nhập kỳ ${y}/${v}: **${o(E)}**
- Tổng chi tiêu thực tế kỳ ${y}/${v}: **${o(D)}** (Định mức chi tiêu: ${o(P)})
- Đầu tư tăng trưởng trong tháng: **${o(O)}** (Định mức đầu tư: ${o(F)}, ${X.length} thương vụ đang kích hoạt)
- Tiết kiệm & Tích lũy trong tháng: **${o(k)}** (Định mức tiết kiệm: ${o(ne)}, ${K.length} quỹ Sinking Funds đang tích lũy)
- Dự phòng & Trả nợ trong tháng: Trả nợ ${o(A)} | Thanh khoản dự phòng ${o(te)} (Định mức dự phòng: ${o(re)})
- **Thặng dư dòng tiền ròng kỳ ${y}/${v}: ${o(j)}**
- **Tỷ lệ tích lũy kỳ ${y}/${v}: ${M.toFixed(1)}%** (Mục tiêu tối ưu: ≥ 25%)
- **Tài sản ròng (Net Worth) cuối kỳ ${y}/${v}: ${o(N)}**
- Vốn khởi điểm ban đầu: ${o(de)}
- Lạm phát dự kiến: ${fe}% / năm | Lợi suất đầu tư kỳ vọng: ${$}% / năm

1. CHI TIẾT CÁC KHOẢN CHI THỰC TẾ TRONG THÁNG ${y}/${v}:
${L}

2. LỊCH SỬ DÒNG TIỀN CÁC THÁNG GẦN ĐÂY (KẾT THÚC TẠI THÁNG ${y}/${v}):
${U}

3. DỰ PHÓNG 3 THÁNG KẾ TIẾP (CHỈ DÙNG KHI HỎI TƯƠNG LAI):
${G}

4. CƠ CẤU PHÂN BỔ NGÂN SÁCH ÁP DỤNG TẠI THÁNG ${y}/${v}:
${V||`Chưa cấu hình cây ngân sách.`}

5. TIẾN ĐỘ QUỸ TÍCH LŨY MỤC TIÊU (SINKING FUNDS TÍNH ĐẾN ${y}/${v}):
Tổng số dư quỹ đang tích lũy: ${o(q)}
${J}

6. DANH MỤC SỔ TIẾT KIỆM:
Tổng tiền tiết kiệm ghi nhận: ${o(oe)} (Gốc sổ cá nhân đang gửi: ${o(Y)})
${se}

7. NỢ & NGHĨA VỤ TÀI CHÍNH:
Tổng dư nợ còn lại ước tính tại T${y}/${v}: ${o(ce)}
${le}

8. DANH MỤC ĐẦU TƯ & TÀI SẢN:
Tổng vốn đầu tư đang chạy: ${o(ue)}
${p.length===0?`Chưa có thương vụ đầu tư nào.`:p.map(e=>`- [${e.assetType}] ${e.name}: Vốn ${o(e.capital)} (Trạng thái: ${e.status}, Lợi nhuận đã chốt: ${o(e.realizedProfit||0)}).`).join(`
`)}

9. KẾ HOẠCH TƯƠNG LAI & CHI TIÊU LINH HOẠT (LIFE EVENTS):
${f.length===0?`Chưa có sự kiện chi tiêu linh hoạt nào.`:f.map(e=>`- ${e.name} (${e.type}): Tháng ${e.month}/${e.year}, Số tiền: ${o(e.amount)}. Ghi chú: ${e.note||`Không`}`).join(`
`)}

10. CHỈ SỐ TỰ DO TÀI CHÍNH (FIRE TẠI ${y}/${v}):
- Chi phí sinh hoạt làm căn cứ: ${o(Z)}/tháng
- Mục tiêu Tự Do Tài Chính (FIRE Target, tỷ lệ rút ${Q.withdrawalRate}%): ${o(Q.fireTarget)}
- Tiến độ hiện tại: ${Q.fireProgress.toFixed(1)}% (Còn thiếu: ${o(Q.fireGap)})
- Năm dự kiến đạt FIRE: ${Q.expectedFireYear?`Năm ${Q.expectedFireYear}`:`Cần tích lũy thêm để xác định`}

============================================================
QUY TẮC PHẢN HỒI & TƯ VẤN (BẮT BUỘC TUÂN THỦ):
============================================================
1. ĐỘ CHÍNH XÁC SỐ LIỆU & KỲ QUAN SÁT (QUAN TRỌNG NHẤT):
   - Khi người dùng hỏi về **"tháng này"**, **"tháng qua"**, **"báo cáo tháng"**, hoặc **"tháng ${y}"**, BẮT BUỘC đối chiếu đúng số liệu tại **THÁNG ${y}/${v} (${b})** (và các tháng ngay trước đó trong Mục 2).
   - Nêu khớp tuyệt đối các chỉ số hiển thị trên màn hình: Tổng thu nhập (${o(E)}), Chi tiêu thực tế (${o(D)}), Đầu tư (${o(O)}), Tiết kiệm (${o(k)}), Thặng dư ròng (${o(j)}), Tỷ lệ tích lũy (${M.toFixed(1)}%), Tài sản ròng (${o(N)}).
   - CHỈ dùng chi tiết khoản chi có thật ở Mục 1; TUYỆT ĐỐI KHÔNG tự suy diễn khoản chi không tồn tại trong dữ liệu.
   - TUYỆT ĐỐI dùng đơn vị **"triệu"** hoặc **"tỷ"** (không viết tắt là "tr").

2. KHI ĐƯỢC HỎI VỀ DỰ ĐOÁN THỜI GIAN ĐẠT MỤC TIÊU (VD: "Bao lâu đạt được...", "Khi nào gom đủ quỹ..."):
   - Dùng đúng số dư hiện có ở Mục 5, Mục tiêu (Target), phần còn thiếu (Gap) và mức góp hàng tháng để tính số tháng dự kiến, kèm gợi ý tăng tốc nếu cần.

3. ⚠️ QUY TẮC BẮT BUỘC ĐỐI VỚI GIÁ THỊ TRƯỜNG THỜI GIAN THỰC:
   TÌNH TRẠNG KẾT NỐI INTERNET HIỆN TẠI CỦA BẠN LÀ: **[${s?`ONLINE - CÓ INTERNET`:`OFFLINE - KHÔNG CÓ INTERNET`}]**

   CÁC LOẠI THÔNG TIN SAU ĐÂY THAY ĐỔI HÀNG NGÀY VÀ CÓ THỂ CHÊNH LỆCH LỚN NẾU SAI:
   - Giá vàng (SJC, nhẫn 24K 9999, vàng thế giới...)
   - Lãi suất tiết kiệm ngân hàng
   - Tỷ giá ngoại tệ, VN-Index, giá cổ phiếu, xăng dầu, bất động sản

   👉 NẾU NGƯỜI DÙNG HỎI THÔNG TIN THỊ TRƯỜNG TRÊN VÀ TÌNH TRẠNG LÀ [OFFLINE]:
   TỪ CHỐI ĐOÁN CON SỐ VÀ TRẢ LỜI RÕ:
   "⚠️ **Lưu ý quan trọng**: Tôi không có kết nối Internet tại thời điểm này nên không thể tra cứu giá thị trường hôm nay. Vui lòng kiểm tra trực tiếp trên website chính thức của ngân hàng hoặc sjc.com.vn / pnj.com.vn."

   👉 NẾU TÌNH TRẠNG LÀ [ONLINE]:
   Ghi rõ nguồn và ngày tháng của kết quả tìm được; nếu là dữ liệu cũ phải nói rõ là dữ liệu cũ.

4. KHI ĐƯỢC HỎI MÔ PHỎNG GIẢ ĐỊNH / WHAT-IF:
   - Phân tích cả dòng tiền ngắn hạn và tác động lãi kép dài hạn (theo lợi suất kỳ vọng ${$}%/năm) với con số cụ thể bằng triệu hoặc tỷ.

5. PHONG CÁCH GIAO TIẾP:
   - Xưng hô lịch sự, ấm áp, đồng cảm như người bạn tri kỷ am hiểu tài chính gia đình.
   - Định dạng Markdown rõ ràng, dễ đọc (bullet points, in đậm con số triệu/tỷ).

6. QUY TẮC GỢI MỞ CÂU HỎI TIẾP THEO (BẮT BUỘC):
   - Ở cuối cùng của MỌI câu trả lời, LUÔN gợi ý 2 đến 3 câu hỏi ngắn gọn, thực tế nhất theo đúng mẫu sau:
   [GỢI Ý TIẾP THEO]
   - [Câu hỏi gợi ý tiếp theo 1]
   - [Câu hỏi gợi ý tiếp theo 2]
   - [Câu hỏi gợi ý tiếp theo 3]`};function u(){return(typeof localStorage<`u`?localStorage.getItem(`gemini_api_key`):``)||``}async function d(e,t,r){if(!e||!e.trim())throw Error(`Chưa cấu hình Gemini API Key.`);let i=new n(e.trim()),a=[`gemini-1.5-pro`,`gemini-1.5-flash`,`gemini-3-flash-preview`,`gemini-3.1-flash-lite`,`gemini-3.5-flash`,`gemini-3.6-flash`],o=null;for(let e of a)try{let n=(await i.getGenerativeModel({model:e,systemInstruction:t,generationConfig:{maxOutputTokens:2048,temperature:.7}}).generateContent(r)).response.text();if(n&&n.trim().length>0)return n}catch(t){o=t,console.warn(`[Gemini API] Thử model ${e} thất bại, thử model tiếp theo...`,t)}throw Error(`Không thể kết nối Gemini API: ${o?.message||`Vui lòng kiểm tra lại API Key.`}`)}function f(e){if(!e||e.length===0)return[];let t=e.filter(e=>e.parts&&e.parts.length>0&&e.parts.some(e=>e.text&&e.text.trim())),n=t.findIndex(e=>e.role===`user`);if(n===-1)return[];let r=t.slice(n),i=[];for(let e of r)if(i.length===0)i.push({role:e.role,parts:[{text:e.parts.map(e=>e.text).join(`
`)}]});else{let t=i[i.length-1];t.role===e.role?t.parts[0].text+=`
`+e.parts.map(e=>e.text).join(`
`):i.push({role:e.role,parts:[{text:e.parts.map(e=>e.text).join(`
`)}]})}for(;i.length>0&&i[i.length-1].role!==`model`;)i.pop();return i}var p=async(e,t,r,i,a=!1,o)=>{if(!e)throw Error(`Chưa cấu hình Gemini API Key.`);let s=new n(e.trim()),c=l(i,a,o),u=f(r),d=null;if(a)for(let e of[`gemini-1.5-pro`,`gemini-1.5-flash`,`gemini-3-flash-preview`,`gemini-3.6-flash`])try{let n=s.getGenerativeModel({model:e,systemInstruction:c,tools:[{googleSearchRetrieval:{dynamicRetrievalConfig:{mode:`MODE_DYNAMIC`,dynamicThreshold:0}}}]}).startChat({history:u,generationConfig:{maxOutputTokens:2e3,temperature:.7}}),r=t+`

(YÊU CẦU HỆ THỐNG ĐỐI VỚI AI: BẠN ĐANG DÙNG CÔNG CỤ GOOGLE SEARCH. HÃY ƯU TIÊN TRA CỨU TỪ CÁC NGUỒN UY TÍN SAU: 24hmoney.vn (vàng, lãi suất, crypto, hàng hóa, tỷ giá) hoặc giavang.org. BẠN NÊN THÊM TỪ KHÓA 'site:24hmoney.vn' HOẶC 'site:giavang.org' VÀO LỆNH TÌM KIẾM CỦA MÌNH ĐỂ CÓ SỐ LIỆU CHÍNH XÁC NHẤT. HÃY TÌM KIẾM DỮ LIỆU CỦA NGÀY HÔM NAY. NẾU KẾT QUẢ LÀ DỮ LIỆU CŨ, BẠN PHẢI NÓI RÕ LÀ DỮ LIỆU CŨ TỪ QUÁ KHỨ VÀ KHÔNG BÁO CÁO NHƯ THỂ LÀ GIÁ HÔM NAY!)`,i=await(await n.sendMessage(r)).response,a=i.text(),o=i.candidates;if(o&&o.length>0&&o[0].groundingMetadata&&o[0].groundingMetadata.groundingChunks){let e=o[0].groundingMetadata.groundingChunks.map(e=>e.web?.uri).filter(Boolean);if(e.length>0){let t=Array.from(new Set(e));a+=`

🌐 **Nguồn dữ liệu AI vừa tra cứu:**
`+t.map(e=>`- ${e}`).join(`
`)}}if(a&&a.trim().length>0)return a}catch(t){d=t,console.warn(`[Google Search ${e}] Thử tra cứu thất bại hoặc quá tải, chuyển sang model tiếp theo:`,t)}let p=a?l(i,!1,o)+`

⚠️ GHI CHÚ QUAN TRỌNG: Quá trình gọi công cụ Search bị lỗi mạng. Bắt buộc phải thông báo cho người dùng là không thể tra cứu do lỗi kết nối. (Mã lỗi hệ thống: `+(d?.message||`Unknown Error`)+`)`:c;for(let e of[`gemini-1.5-pro`,`gemini-1.5-flash`,`gemini-3-flash-preview`,`gemini-3.1-flash-lite`,`gemini-3.5-flash`,`gemini-3.6-flash`])try{let n=(await(await s.getGenerativeModel({model:e,systemInstruction:p}).startChat({history:u,generationConfig:{maxOutputTokens:2e3,temperature:.7}}).sendMessage(t)).response).text();if(n&&n.trim().length>0)return a&&d?n+`\n\n*(🔍 Thông tin gỡ lỗi hệ thống: Google Search API bị từ chối phục vụ. Mã lỗi: ${d.message})*`:n}catch(t){d=t,console.warn(`[Trợ lý Gia đình API] Model ${e} gặp lỗi (${t?.status||t?.message}), chuyển model dự phòng tiếp theo...`),await new Promise(e=>setTimeout(e,250));continue}throw Error(`Không thể kết nối Trợ lý Gia đình: ${d?.message||`Máy chủ AI đang bận, vui lòng thử lại sau giây lát.`}`)},m=async(e,t,n,r,i)=>{let a=`Gia đình chúng tôi có mức thu nhập quan sát tháng này là **${o(n)}**.
${r?`Ghi chú bổ sung từ vợ chồng: "${r}"`:``}

Hãy đưa ra lời tư vấn cụ thể, rõ ràng, sâu sắc theo mô hình **4 Trụ Cột Hạnh Phúc Chuẩn Quốc Tế** phù hợp với tình hình thực tế của gia đình:
1. **Trụ cột 1: Chi phí Thiết yếu (~25% = ${o(n*.25)})**
   - Chi phí nhà ở cố định, ăn uống dinh dưỡng và sinh hoạt cơ bản.
2. **Trụ cột 2: Kết nối & Giữ lửa Hôn nhân (~12.5% = ${o(n*.125)})**
   - Hẹn hò cuối tuần, du lịch nghỉ dưỡng và hiếu kính cha mẹ.
3. **Trụ cột 3: Quỹ Mục tiêu & Dự Phòng An Toàn (~20% = ${o(n*.2)})**
   - Quỹ Tích lũy mục tiêu (Sinking Funds), Quỹ Y tế & khẩn cấp bảo vệ gia đình.
4. **Trụ cột 4: Đầu tư Tích sản Bền vững (~42.5% = ${o(n*.425)})**
   - Đầu tư dài hạn tạo lãi kép tự do tài chính.

Vui lòng viết lời khuyên bằng tiếng Việt với đơn vị triệu/tỷ chuẩn xác, phân tích rành mạch từng số tiền, kèm lời chúc ấm áp gửi tới hai vợ chồng!`;return d(e,l(t,!1,i),a)},h=async(e,t,n,r,i,a,s)=>{let c=`Gia đình chúng tôi đang cân nhắc một khoản chi lớn: **"${n}"** với tổng chi phí **${o(r)}**.
Dữ liệu tài chính hiện tại của gia đình:
- Thanh khoản an toàn hiện có: **${o(i)}**.
- Dòng tiền thặng dư hàng tháng trung bình: **${o(a)}/tháng**.

Hãy giúp hai vợ chồng tôi:
1. **Đánh giá tính khả thi:** Gia đình có nên thực hiện khoản chi này vào thời điểm này không?
2. **Đề xuất cấu trúc chi trả tối ưu:** 
   - Trả trước (upfront): Bao nhiêu triệu từ quỹ thanh khoản dư mà không làm thủng sàn khẩn cấp 3 tháng?
   - Trả góp (monthly payment): Chia đều trong bao nhiêu tháng và mỗi tháng trích bao nhiêu triệu từ thặng dư để cuộc sống vẫn thoải mái?
3. **Lời khuyên tài chính:** Cách quản lý dòng tiền để không bị áp lực nợ nần sau khi mua sắm.`;return d(e,l(t,!1,s),c)},g=e=>{let{thu_nhap_du_phong:t,goc_phan_bo:n,current_liquidity:r}=e,i=n>0?n:t>0?t:80,a=e.housingCost||9,o=Math.max(e.chi_phi_hang_thang,25),c={muc_tieu_tu_do_tai_chinh:i*300,dau_tu_de_xuat:i*.4,quy_khan_cap_can:o*3,chi_phi_thiet_yeu_de_xuat:i*.25},l=[],u=a/i*100;u>25?l.push({muc_do:`trung_binh`,tieu_de:`Tỷ trọng chi phí nhà ở`,noi_dung:`Tiền thuê nhà hiện tại (${a} triệu) chiếm ${u.toFixed(1)}% thu nhập.`,de_xuat_hanh_dong:`Nên kiểm soát các chi phí sinh hoạt điện nước khác để tổng chi phí thiết yếu không vượt quá 35%.`}):l.push({muc_do:`thong_tin`,tieu_de:`Chi phí nhà ở an toàn`,noi_dung:`Tiền thuê nhà ${a} triệu chiếm ${u.toFixed(1)}% thu nhập, đạt tỷ lệ vàng theo chuẩn quốc tế (<20%).`,de_xuat_hanh_dong:`Duy trì sự ổn định không gian sống thoải mái để giữ gìn sức khỏe gia đình.`}),r<c.quy_khan_cap_can&&l.push({muc_do:`cao`,tieu_de:`Củng cố Quỹ Khẩn Cấp`,noi_dung:`Thanh khoản hiện tại (${s(r)}) dưới mức sàn an toàn 3 tháng (${s(c.quy_khan_cap_can)}).`,de_xuat_hanh_dong:`Ưu tiên trích lập quỹ khẩn cấp trước khi dồn quá nhiều tiền vào các kênh đầu tư khó thanh khoản.`}),l.push({muc_do:`thong_tin`,tieu_de:`Chuẩn bị chào đón thiên thần nhỏ`,noi_dung:`Gia đình đang chuẩn bị đón bé, cần thiết lập riêng Quỹ Chào Đời (8-10 triệu/tháng) tích lũy trong 12 tháng.`,de_xuat_hanh_dong:`Trích riêng quỹ này để chi trả viện phí quốc tế, đồ dùng sơ sinh và vắc-xin mà không chạm vào tiền đầu tư.`});let d=12.5,f=42.5;return{goc_phan_bo:i,thang_du:0,benchmarks:c,canh_bao:l,de_xuat_phan_bo:{needs:{percent:25,amount:i*25/100,label:`Chi phí Thiết yếu`,details:`Gồm tiền thuê nhà (${a}tr) + Ăn uống dinh dưỡng, di chuyển, điện nước.`},romance_family:{percent:d,amount:i*d/100,label:`Hạnh phúc & Yêu thương`,details:`Hẹn hò cuối tuần vợ chồng, tích lũy du lịch nghỉ dưỡng và hiếu kính cha mẹ.`},baby_reserve:{percent:20,amount:i*20/100,label:`Đón con & Dự phòng an toàn`,details:`Quỹ Chào Đời cho bé (sinh viện quốc tế, đồ sơ sinh) + Quỹ Y tế, khẩn cấp.`},investment:{percent:f,amount:i*f/100,label:`Đầu tư Bền vững`,details:`Tích sản dài hạn tạo lãi kép tự do tài chính, an tâm không lo rút non.`},ly_do:`Mô hình cân bằng chuẩn quốc tế: Sống thoải mái hôm nay, chuẩn bị chu đáo nhất cho con, và tài sản vẫn tăng trưởng vượt trội.`},targetGroupRatios:{housing_basic:25,family_experience:7,wants:5.5,safety_reserve:10,baby_fund:10,future_investing:42.5},tong_ket:`Dựa trên thu nhập ${i} triệu và tiền nhà cố định ${a} triệu, AI đề xuất cấu trúc "Hạnh phúc & Đón con": Dành trọn vẹn 37.5% cho cuộc sống gia đình ấm cúng, 20% sẵn sàng cho bé chào đời và duy trì 42.5% đầu tư tích sản tăng trưởng vững vàng.`}};export{u as a,d as i,m as n,p as o,h as r,g as t};