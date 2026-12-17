<template>
  <GuideSection id="quote" title="ตรวจใบเสนอราคาให้ครบก่อนกดส่ง">
    <p>ระบบสร้างฉบับร่างจากของที่จองไว้ เลขที่รันให้เอง และยืนราคา 15 วัน เปิดจากเมนู <b>ใบเสนอราคา</b></p>
    <GuideFigure name="22-quote" alt="รายละเอียดใบเสนอราคาฉบับร่าง" :width="1074" :height="867" side>
      <GuideSteps>
        <li>แก้ไข ได้เฉพาะตอนเป็นฉบับร่าง</li>
        <li>ส่งใบเสนอราคา เพื่อล็อกเนื้อหาและเลื่อนงานเป็น "เสนอราคา"</li>
      </GuideSteps>
    </GuideFigure>
    <GuideFigure name="23-quote-edit" alt="แก้ส่วนลดและค่าจัดส่ง" :width="1074" :height="1170" side>
      <GuideSteps>
        <li>ส่วนลดเพิ่มเติมเป็นบาท</li>
        <li>ค่าจัดส่ง</li>
        <li>มัดจำประกันสินค้า คืนให้ลูกค้าหลังคืนของครบ</li>
      </GuideSteps>
      <p>ราคาทุกช่องรวม VAT 7% แล้ว ยอดด้านขวาเปลี่ยนตามทันที</p>
    </GuideFigure>
    <UAlert color="error" icon="solar:danger-triangle-linear">
      <template #title>ปุ่ม "ส่ง" ไม่ได้ส่งอีเมลหาลูกค้า</template>
      <template #description>ปุ่มนี้เปลี่ยนสถานะเท่านั้น ให้เปิดเมนู ⋯ ท้ายแถวเพื่อดูเอกสาร ดาวน์โหลด PDF แล้วส่งให้ลูกค้าเอง ใบแจ้งหนี้ก็เหมือนกัน</template>
    </UAlert>
    <GuideFigure name="doc-quotation" alt="ใบเสนอราคา PDF" :width="909" :height="1286" side>
      <p>ตัวอย่าง PDF ที่ลูกค้าได้รับ ชื่อบริษัทและบัญชีธนาคารมาจากหน้าตั้งค่า</p>
    </GuideFigure>
    <GuideTopic title="บันทึกคำตอบของลูกค้า">
      <GuideFigure name="24-quote-accept" alt="ใบเสนอราคาที่ส่งแล้ว" :width="1074" :height="867" side>
        <GuideSteps>
          <li>ลูกค้าตกลง กด "ยอมรับ" งานเลื่อนเป็น "ยืนยันแล้ว" และออกใบแจ้งหนี้ได้</li>
          <li>ลูกค้าไม่ตกลง กด "ปฏิเสธ"</li>
        </GuideSteps>
      </GuideFigure>
    </GuideTopic>
  </GuideSection>
</template>
