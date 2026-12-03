# نشر المنصة على Oracle Cloud (مجاناً)

النتيجة: موقع يعمل على مدار الساعة برابط HTTPS مثل `https://140-238-1-2.sslip.io`، وقاعدة بيانات محفوظة، ونسخة احتياطية يومية تلقائية.

المدة المتوقّعة: حوالي ساعة في المرة الأولى.

---

## 1. الحسابات المطلوبة (كلها مجانية)

| الحساب | لماذا | ملاحظة |
|---|---|---|
| [Oracle Cloud](https://www.oracle.com/cloud/free/) | السيرفر | يطلب بطاقة بنكية للتحقّق فقط؛ الخدمات «Always Free» لا تُخصم. |
| [GitHub](https://github.com) | نقل الكود إلى السيرفر | مستودع خاص (Private). |
| [Azure](https://azure.microsoft.com/free/) | الأصوات العبرية | أنشئ مورد **Speech** بخطة **Free F0**، وخذ منه `Key` و`Region`. |
| Gmail | رسائل استرجاع كلمة المرور | فعّل التحقّق بخطوتين، ثم أنشئ «كلمة مرور تطبيقات» من: Google Account ← Security ← App passwords. |

## 2. إنشاء السيرفر

1. Oracle Cloud ← **Compute ← Instances ← Create instance**.
2. Image: **Ubuntu 22.04** (أو 24.04).
3. Shape: **VM.Standard.E2.1.Micro** (مجاني دائماً). إذا ظهر «Out of capacity» جرّب **Ampere A1** أو منطقة توافر (Availability Domain) أخرى.
4. Networking: فعّل **Assign a public IPv4 address**.
5. SSH keys: اختر **Generate a key pair** ونزّل المفتاح الخاص (`.key`) واحفظه.
6. بعد الإنشاء: افتح الشبكة الافتراضية (VCN) ← **Security Lists ← Default** ← **Add Ingress Rules**:
   - Source CIDR `0.0.0.0/0`، Protocol TCP، Destination port **80**
   - وقاعدة أخرى للمنفذ **443**

## 3. رفع الكود إلى GitHub (من جهازك)

أنشئ مستودعاً خاصاً فارغاً على GitHub باسم `hebrew-academy`، ثم في مجلد المشروع:

```powershell
git init -b main
git add .
git commit -m "العبرية بين يديك"
git remote add origin https://github.com/<اسم-حسابك>/hebrew-academy.git
git push -u origin main
```

ملفات `.env` وقاعدة البيانات المحلية مستثناة تلقائياً ولن تُرفع.

## 4. تجهيز السيرفر

اتصل بالسيرفر (استبدل المسار والعنوان):

```powershell
ssh -i C:\path\to\ssh-key.key ubuntu@<IP-السيرفر>
```

ثم على السيرفر:

```bash
git clone https://github.com/<اسم-حسابك>/hebrew-academy.git
cd hebrew-academy
sudo bash deploy/setup.sh
```

> للمستودع الخاص سيطلب `git clone` اسم المستخدم و«كلمة مرور» هي [Personal Access Token](https://github.com/settings/tokens) بصلاحية قراءة المستودع.

في النهاية يطبع السكربت رابط موقعك، مثل `https://140-238-1-2.sslip.io`.
إذا كان لديك نطاق خاص، وجّهه إلى عنوان السيرفر ثم شغّل: `sudo bash deploy/setup.sh academy.example.com`.

## 5. الإعدادات والمشرف

```bash
sudo nano .env
```

املأ: `SMTP_USER` و`SMTP_PASS` (كلمة مرور التطبيقات) و`MAIL_FROM` و`AZURE_SPEECH_KEY` و`AZURE_SPEECH_REGION`. ثم:

```bash
sudo systemctl restart hebrew-academy
sudo -u academy node --env-file=.env server/scripts/create-admin.js you@example.com 'كلمة-مرور-قوية' 'اسمك'
```

## 6. توليد الأصوات العبرية

```bash
sudo -u academy node --env-file=.env server/scripts/generate-audio.js
```

يستغرق حوالي 25 دقيقة (الخطة المجانية تسمح بنحو 20 طلباً في الدقيقة)، ويستهلك حوالي 8,000 حرف من أصل 500,000 مجانية شهرياً.
عند تعديل درس من لوحة الإدارة تُولَّد أصواته الجديدة تلقائياً.

## 7. اختبار قبل التسليم

- [ ] الصفحة الرئيسية تفتح بـ HTTPS من الجوال والحاسوب.
- [ ] زر الاستماع يعمل في درس «التحية والتعارف» وعلى الجوال.
- [ ] إنشاء حساب طالب، وإكمال اختبار، وظهور النتيجة في «لوحتي».
- [ ] «نسيت كلمة المرور؟» يرسل رسالة تصل إلى البريد.
- [ ] الدخول كمشرف وتعديل درس.

## الصيانة

| المهمة | الأمر (على السيرفر داخل مجلد المشروع) |
|---|---|
| نشر تحديث بعد `git push` | `sudo bash deploy/update.sh` |
| عرض السجلات | `sudo journalctl -u hebrew-academy -f` |
| نسخة احتياطية فورية | `sudo -u academy node --env-file=.env server/scripts/backup.js` |
| مكان النسخ الاحتياطية | `server/data/backups/` (آخر 14 نسخة، يومياً) |
