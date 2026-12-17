<template>
  <GuideSection id="project" title="หนึ่งงานเท่ากับหนึ่งโปรเจกต์">
    <p>ของ ทีม รถ เอกสาร และเงินของงานนั้นอยู่ในโปรเจกต์เดียวกันทั้งหมด เริ่มจากมีลูกค้าก่อน</p>
    <GuideTopic title="เพิ่มลูกค้า">
      <GuideFigure name="17-customer" alt="ฟอร์มเพิ่มลูกค้า" :width="1074" :height="1251" side>
        <GuideSteps>
          <li>ชื่อลูกค้า</li>
          <li>บริษัทหรือบุคคล</li>
          <li>อีเมล</li>
          <li>โทรศัพท์</li>
          <li>บันทึก</li>
        </GuideSteps>
        <p>ใส่เครดิต (วัน) ถ้ามี ระบบใช้กำหนดวันครบชำระ ไม่ใส่จะเป็น 7 วัน ส่วนลดประจำถูกใช้ตอนสร้างใบเสนอราคาจากโปรเจกต์</p>
      </GuideFigure>
    </GuideTopic>
    <GuideTopic title="สร้างโปรเจกต์">
      <p>ไปที่ <b>โปรเจกต์และการจอง</b> แล้วกด "โปรเจกต์ใหม่"</p>
      <GuideFigure name="18-project-new" alt="ฟอร์มโปรเจกต์ใหม่">
        <GuideSteps>
          <li>รหัสโปรเจกต์ ตั้งเองและห้ามซ้ำ</li>
          <li>ชื่องาน</li>
          <li>ลูกค้า</li>
          <li>ผู้จัดการงาน</li>
          <li>วันเริ่ม ให้รวมวันที่ของออกจากคลัง</li>
          <li>วันสิ้นสุด ให้รวมวันที่ของกลับถึงคลัง</li>
          <li>สร้าง</li>
        </GuideSteps>
      </GuideFigure>
      <UAlert color="warning" icon="solar:info-circle-linear">
        <template #description>จองอุปกรณ์ได้เฉพาะในช่วงวันของโปรเจกต์ และระบบใช้ช่วงนี้คิดทั้งค่าเช่าและจำนวนของที่ว่าง</template>
      </UAlert>
      <GuideFigure name="19-project" alt="หน้าโปรเจกต์">
        <GuideSteps>
          <li>ขั้นตอนของงาน เลื่อนเองเมื่อส่งใบเสนอราคา เบิกของ รับคืน หรือส่งใบแจ้งหนี้</li>
          <li>แท็บข้อมูลแต่ละด้านของงาน</li>
          <li>เปลี่ยนสถานะเอง พิมพ์ใบเช็ก คัดลอก หรือยกเลิกงาน</li>
        </GuideSteps>
      </GuideFigure>
    </GuideTopic>
    <GuideTopic title="เลือกอุปกรณ์">
      <GuideFigure name="20-project-equipment" alt="แท็บอุปกรณ์ในโปรเจกต์">
        <GuideSteps>
          <li>ค้นด้วยชื่อ SKU หรือยี่ห้อ ตัวเลข "ว่าง" คือจำนวนที่เหลือในวันงานนี้</li>
          <li>ใส่จำนวน</li>
          <li>กดบวกเพื่อจอง ของถูกกันไว้ทันที</li>
          <li>ครบแล้วกด "สร้างใบเสนอราคา"</li>
        </GuideSteps>
        <p>แก้จำนวนหรือลบได้จากตารางด้านขวา จนกว่าจะเบิกของออก มีชุดสำเร็จอยู่แล้วกด "จองทั้งแพ็กเกจ"</p>
      </GuideFigure>
    </GuideTopic>
  </GuideSection>
</template>
