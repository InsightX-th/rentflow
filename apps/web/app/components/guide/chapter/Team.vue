<template>
  <GuideSection id="team" title="จัดคนและรถก่อนวันงาน">
    <GuideTopic title="มอบหมายทีมงาน">
      <p>ไปที่ <b>ตารางทีมงาน</b> กด "มอบหมายทีมงาน" หรือลากชื่องานทางซ้ายไปวางบนแถวของคนและวันที่ต้องการ</p>
      <GuideFigure name="31-crew-add" alt="ฟอร์มมอบหมายทีมงาน" :width="1074" :height="1170" side>
        <GuideSteps>
          <li>โปรเจกต์</li>
          <li>สมาชิก</li>
          <li>หน้าที่ในงานนี้</li>
          <li>วันเวลาเริ่ม</li>
          <li>วันเวลาสิ้นสุด</li>
          <li>ค่าแรงต่อวัน นำไปคิดต้นทุนของงาน</li>
        </GuideSteps>
      </GuideFigure>
      <GuideFigure name="32-crew" alt="ตารางทีมงาน">
        <p>แถบสีแดงพร้อมเครื่องหมายเตือนคือคนที่มีงานซ้อนเวลากัน กดที่แถบเพื่อแก้</p>
      </GuideFigure>
    </GuideTopic>
    <GuideTopic title="จัดรถขนส่ง">
      <p>เพิ่มรถที่แท็บ "รถ" ในหน้า <b>วางแผนขนส่ง</b> ก่อน แล้วกด "จัดรถขนส่ง"</p>
      <GuideFigure name="33-transport-add" alt="ฟอร์มจัดรถขนส่ง" :width="1074" :height="1170" side>
        <GuideSteps>
          <li>รถ</li>
          <li>ส่งอุปกรณ์หรือรับอุปกรณ์กลับ สร้างแยกเที่ยวกัน</li>
          <li>วันและเวลานัดหมาย</li>
          <li>ต้นทาง</li>
          <li>ปลายทาง</li>
        </GuideSteps>
      </GuideFigure>
    </GuideTopic>
    <GuideTopic title="ใส่กำหนดการของงาน">
      <GuideFigure name="34-schedule" alt="แท็บตารางเวลาของโปรเจกต์">
        <p>ในโปรเจกต์ เปิดแท็บ "ตารางเวลา" ใส่เวลาอย่างน้อย 2 ขั้น แถบเวลาจะขึ้นให้เห็นทั้งงาน รถและทีมที่จัดไว้แสดงทางขวา</p>
      </GuideFigure>
    </GuideTopic>
  </GuideSection>
</template>
