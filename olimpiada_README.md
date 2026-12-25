# Python olimpiada platformasi

Bu alohida sahifa mavjud Supabase loyihasidagi `Xalqaro Olimpiada G‘oliblari kubogi` qoralama musobaqasiga ulanadi. Hozircha 5 tagacha o‘quvchi hisobi uchun mo‘ljallangan. Sayt faqat o‘quvchi/o‘qituvchi kirishi bilan ochiladi.

## O‘rnatish tartibi

1. Supabase SQL Editor’da `olimpiada/setup.sql` faylini bir marta ishga tushiring. Bu yashirin testlarni va ishonchli baholash uchun kerakli ustunni qo‘shadi; musobaqani boshlamaydi.
2. Supabase Edge Functions’da `supabase/functions/olimpiada-judge/index.ts` funksiyasini `olimpiada-judge` nomi bilan joylang.
3. Function secrets ichida `JUDGE0_AUTH_TOKEN` ni belgilang. Tokenni GitHub fayllariga yoki brauzer kodiga qo‘ymang. Maxsus URL yoki auth header berilgan Judge0 serveri ishlatilsa, mos ravishda `JUDGE0_API_URL` va `JUDGE0_AUTH_HEADER` secrets’ini ham belgilang.
4. `olimpiada/index.html` faylini GitHub Pages yoqilgan repozitoriydagi `olimpiada/index.html` manziliga yuklang. Shunda sahifa `https://mahliyooktamova11-collab.github.io/informatika-nazorat-testi/olimpiada/` manzilida ochiladi.
5. Supabase Auth’da 5 ta o‘quvchi uchun hisob yarating va ularning profillarida `role = 'student'` bo‘lishini tekshiring. O‘quvchilarga login va vaqtinchalik parollarni alohida, yopiq tarzda bering. O‘qituvchi hisobi `role = 'teacher'` bo‘lishi kerak.
6. O‘qituvchi sahifani `.../olimpiada/#teacher` orqali ochib, reytingni ko‘radi va musobaqani boshlaydi. Boshlangach umumiy 60 daqiqa ishlaydi.

## Judge0

Platforma o‘quvchi Python kodini Judge0 serveriga yuborib, natijani Edge Function’da tekshiradi. Judge0 tokeni kerak; token sozlanmaguncha kod ishga tushirish va baholash ishlamaydi. Bepul ommaviy Judge0 serveridagi kirish/rate limitlari xizmatga qarab farq qilishi mumkin. Tokenni suhbatga yubormang; Supabase Function secrets ichiga kiriting.

Baholash yashirin testlar bilan server tomonda bajariladi. Brauzer yashirin kirish/chiqishlarni o‘qiy olmaydi, `submissions` jadvaliga esa faqat Edge Function yozadi. Reytingda har masala uchun eng yuqori ball hisoblanadi.

## O‘quvchi hisoblari

Hozir 5 ta hisob yetarli. Supabase Auth’da har biriga alohida email-login va parol beriladi; platformada kirish uchun email va parol yoziladi. Haqiqiy email manzillar bo‘lmasa, Supabase Auth sozlamalarida email tasdiqlash o‘chirilgan holda o‘qituvchi boshqaradigan login email’lar ishlatilishi mumkin. Parollarni ommaviy GitHub repozitoriyga yozmang.
