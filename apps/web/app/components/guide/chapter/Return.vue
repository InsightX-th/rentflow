<template>
  <GuideSection id="return" title="รับคืนด้วยการสแกน แล้วตรวจสภาพทันที">
    <GuideFigure name="39-return" alt="หน้าสแกนรับคืน">
      <GuideSteps>
        <li>สแกนทีละชิ้น แล้วกด "ยืนยันรับคืน"</li>
      </GuideSteps>
      <p>ของที่ยังไม่กลับแสดงอยู่ใต้ "ของที่ยังไม่คืน" รับคืนบางส่วนก่อนได้ ที่เหลือจะถูกเตือนเมื่อเกินกำหนด</p>
    </GuideFigure>
    <GuideTopic title="พบรอยหรืออาการผิดปกติ">
      <p>ไปที่ <b>ตรวจสภาพ</b> แล้วกด "ตรวจสภาพใหม่"</p>
      <GuideFigure name="40-inspect" alt="ฟอร์มตรวจสภาพ" :width="1074" :height="912" side>
        <GuideSteps>
          <li>รุ่นอุปกรณ์</li>
          <li>เครื่องที่ตรวจ</li>
          <li>ผ่าน ไม่ผ่าน หรือมีข้อสังเกต</li>
          <li>บันทึกสิ่งที่พบ</li>
        </GuideSteps>
      </GuideFigure>
    </GuideTopic>
    <GuideTopic title="ต้องซ่อม">
      <p>ไปที่ <b>ซ่อมบำรุง</b> แล้วกด "แจ้งซ่อม / บำรุงรักษา"</p>
      <GuideFigure name="41-repair" alt="ฟอร์มแจ้งซ่อม" :width="1074" :height="1022" side>
        <GuideSteps>
          <li>รุ่นอุปกรณ์</li>
          <li>เครื่องที่เสีย ระบุทุกครั้งเพื่อกันเครื่องนี้ออกจากของที่ให้เช่า</li>
          <li>อาการหรืองานที่ต้องทำ</li>
          <li>ใบใหม่เริ่มที่ "เปิด" เสมอ</li>
        </GuideSteps>
      </GuideFigure>
      <UAlert color="warning" icon="solar:info-circle-linear">
        <template #description>เครื่องจะถูกกันออกจากของที่ให้เช่าเมื่อเปลี่ยนใบซ่อมเป็น "กำลังดำเนินการ" และกลับมาให้เช่าได้เมื่อเปลี่ยนเป็น "เสร็จแล้ว" แค่แจ้งซ่อมไว้ยังถูกเบิกได้</template>
      </UAlert>
    </GuideTopic>
  </GuideSection>
</template>
