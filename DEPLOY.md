# نشر المنصة على Azure for Students (مجاناً وبدون بطاقة بنكية)

النتيجة: موقع يعمل على مدار الساعة برابط HTTPS مثل `https://20-74-1-2.sslip.io`، وقاعدة بيانات محفوظة، ونسخة احتياطية يومية تلقائية، وأصوات عبرية من الحساب نفسه.

المدة المتوقّعة: حوالي ساعة في المرة الأولى.

> يعمل السكربت نفسه على أي سيرفر Ubuntu آخر (Oracle Cloud أو أي VPS)؛ الخطوتان 1 و2 فقط تختلفان.

---

## 1. الحسابات المطلوبة

| الحساب | لماذا | ملاحظة |
|---|---|---|
| [Azure for Students](https://azure.microsoft.com/free/students) | السيرفر + الأصوات العبرية | بالإيميل الجامعي، بدون بطاقة، رصيد 100$. |
| GitHub | نقل الكود إلى السيرفر | المستودع جاهز. |
| Gmail | رسائل استرجاع كلمة المرور | فعّل التحقّق بخطوتين، ثم أنشئ «كلمة مرور تطبيقات» من: Google Account ← Security ← App passwords. |

## 2. إنشاء السيرفر على Azure

من [portal.azure.com](https://portal.azure.com): **Virtual machines ← Create ← Azure virtual machine**.

| الحقل | القيمة |
|---|---|
| Subscription | Azure for Students |
| Resource group | Create new ← `hebrew-academy` |
| Virtual machine name | `hebrew-academy` |
| Region | **(Europe) Austria East** (أو Belgium Central) — حساب الطلاب يسمح بمناطق محدّدة فقط |
| Availability options | No infrastructure redundancy required |
| Image | **Ubuntu Server 22.04 LTS** (أو 24.04) |
| Size | **Standard_B2ats_v2** (2 vCPU، 1 GB) — أرخص حجم له حصة في حساب الطلاب؛ بديل: Standard_B2als_v2 |
| Authentication type | SSH public key |
| Username | `azureuser` |
| SSH public key source | Generate new key pair |
| Public inbound ports | Allow selected ports ← **SSH (22)** و**HTTP (80)** و**HTTPS (443)** |

ثم **Review + create ← Create**، ونزّل ملف المفتاح (`.pem`) عندما يُطلب واحفظه في مكان آمن.
بعد الإنشاء انسخ **Public IP address** من صفحة السيرفر.

> التكلفة من الرصيد: السيرفر B2ats_v2 مع قرص Standard SSD وعنوان IP حوالي 10–15$ شهرياً، أي أن رصيد الـ 100$ يكفي عدة أشهر. تابع الاستهلاك من قسم Education في البوابة.
>
> إذا ظهر خطأ QuotaExceeded فالحجم ليس له حصة في حسابك: اختر حجماً آخر من القائمة أعلاه.

### مورد الأصوات (Speech)

**Create a resource ← ابحث عن Speech ← Speech service ← Create**:
- Resource group: `hebrew-academy`
- Region: **Germany West Central**
- Name: `hebrew-academy-speech`
- Pricing tier: **Free F0**

بعد الإنشاء: **Keys and Endpoint** ← انسخ **KEY 1** و**Location/Region**. هذه القيم تُكتب في ملف `.env` على السيرفر فقط — لا ترسلها لأحد.

## 3. الكود على GitHub

تمّ: https://github.com/nooralnimer2006-cell/hebrew-academy (بعد أي تعديل محلي: `git push`).

## 4. تجهيز السيرفر

اتصل بالسيرفر من PowerShell (استبدل المسار والعنوان):

```powershell
icacls "$env:USERPROFILE\Downloads\hebrew-academy_key.pem" /inheritance:r /grant:r "$($env:USERNAME):R"
ssh -i "$env:USERPROFILE\Downloads\hebrew-academy_key.pem" azureuser@<IP-السيرفر>
```

ثم على السيرفر:

```bash
sudo git clone https://github.com/nooralnimer2006-cell/hebrew-academy.git /opt/hebrew-academy
cd /opt/hebrew-academy
sudo bash deploy/setup.sh
```

> المستودع خاص؛ سيطلب `git clone` اسم المستخدم و«كلمة مرور» هي [Personal Access Token](https://github.com/settings/tokens?type=beta) بصلاحية **Contents: Read-only** على هذا المستودع.

في النهاية يطبع السكربت رابط موقعك، مثل `https://20-74-1-2.sslip.io`.
إذا كان لديك نطاق خاص، وجّهه إلى عنوان السيرفر ثم شغّل: `sudo bash deploy/setup.sh academy.example.com`.

## 5. الإعدادات والمشرف

```bash
sudo nano .env
```

املأ: `SMTP_USER` و`SMTP_PASS` (كلمة مرور التطبيقات) و`MAIL_FROM` و`AZURE_SPEECH_KEY` و`AZURE_SPEECH_REGION` (مثل `germanywestcentral`). احفظ بـ Ctrl+O ثم Enter، واخرج بـ Ctrl+X. ثم:

```bash
sudo systemctl restart hebrew-academy
sudo -u academy node --env-file=.env server/scripts/create-admin.js you@example.com 'كلمة-مرور-قوية' 'اسمك'
```

## 6. توليد الأصوات العبرية

```bash
sudo systemd-run --uid=academy --working-directory=/opt/hebrew-academy --unit=hebrew-audio node --env-file=.env server/scripts/generate-audio.js
sudo journalctl -u hebrew-audio -f      # للمتابعة؛ Ctrl+C للخروج دون إيقاف التوليد
```

يعمل في الخلفية حتى لو أُغلق الاتصال. يستغرق حوالي 25 دقيقة (الخطة المجانية تسمح بنحو 20 طلباً في الدقيقة)، ويستهلك حوالي 8,000 حرف من أصل 500,000 مجانية شهرياً.
عند تعديل درس من لوحة الإدارة تُولَّد أصواته الجديدة تلقائياً.

## 7. اختبار قبل التسليم

- [ ] الصفحة الرئيسية تفتح بـ HTTPS من الجوال والحاسوب.
- [ ] زر الاستماع يعمل في درس «التحية والتعارف» وعلى الجوال.
- [ ] إنشاء حساب طالب، وإكمال اختبار، وظهور النتيجة في «لوحتي».
- [ ] «نسيت كلمة المرور؟» يرسل رسالة تصل إلى البريد.
- [ ] الدخول كمشرف وتعديل درس.
- [ ] شخص يتقن العبرية استمع إلى عيّنة من الأصوات.

## الصيانة

| المهمة | الأمر (على السيرفر داخل مجلد المشروع) |
|---|---|
| نشر تحديث بعد `git push` | `sudo bash deploy/update.sh` |
| عرض السجلات | `sudo journalctl -u hebrew-academy -f` |
| نسخة احتياطية فورية | `sudo -u academy node --env-file=.env server/scripts/backup.js` |
| مكان النسخ الاحتياطية | `server/data/backups/` (آخر 14 نسخة، يومياً) |
| متابعة الرصيد | Azure portal ← Education ← Overview |
