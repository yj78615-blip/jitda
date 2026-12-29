// 시험용 가짜 Storage 서명: NODE_OPTIONS="--import ./.omo/fake_storage.mjs" SUPABASE_URL=https://fake.supabase.co 로 서버를 띄운다.
const o=globalThis.fetch;
globalThis.fetch=async(u,i)=>{const s=String(u?.url??u);
 if(s.startsWith('https://fake.supabase.co/')){const p=s.split('/object/upload/sign/')[1];return Response.json({url:`/object/upload/sign/${p}?token=t`});}
 return o(u,i)};
