<template>
  <GuideSection id="deposit" title="เก็บมัดจำจากแท็บการเงินของโปรเจกต์">
    <GuideFigure name="25-finance" alt="แท็บการเงิน">
      <GuideSteps>
        <li>ออกใบแจ้งหนี้มัดจำ กดได้หลังลูกค้ายอมรับใบเสนอราคา</li>
        <li>ออกใบแจ้งหนี้ส่วนที่เหลือ</li>
        <li>บันทึกค่าใช้จ่ายของงาน เพื่อให้กำไรขาดทุนถูกต้อง</li>
      </GuideSteps>
    </GuideFigure>
    <GuideFigure name="26-deposit" alt="กำหนดเปอร์เซ็นต์มัดจำ" :width="1074" :height="459" side>
      <GuideSteps>
        <li>ใส่เปอร์เซ็นต์ ระบบคำนวณยอดให้ดูก่อน</li>
        <li>สร้างใบแจ้งหนี้ฉบับร่าง</li>
      </GuideSteps>
    </GuideFigure>
    <GuideFigure name="27-invoice-draft" alt="ใบแจ้งหนี้ฉบับร่าง">
      <GuideSteps>
        <li>ดูใบแจ้งหนี้ และดาวน์โหลด PDF ไปส่งลูกค้า</li>
        <li>กด "ส่งแล้ว" หลังส่งให้ลูกค้า ปุ่มรับชำระจะขึ้นแทน</li>
      </GuideSteps>
    </GuideFigure>
    <GuideTopic title="เงินเข้าแล้ว บันทึกรับชำระ">
      <GuideFigure name="28-payment" alt="ฟอร์มบันทึกรับชำระ" :width="1074" :height="666" side>
        <GuideSteps>
          <li>จำนวนเงิน ใส่ยอดคงเหลือมาให้ แก้ได้ถ้าลูกค้าจ่ายบางส่วน</li>
          <li>วิธีชำระ</li>
          <li>เลขอ้างอิงจากสลิป</li>
          <li>วันที่เงินเข้า</li>
          <li>บันทึก</li>
        </GuideSteps>
      </GuideFigure>
      <GuideFigure name="29-invoice-paid" alt="ใบแจ้งหนี้ที่ชำระครบ">
        <GuideSteps>
          <li>เปิดใบเสร็จรับเงินของงวดนั้น</li>
        </GuideSteps>
      </GuideFigure>
    </GuideTopic>
    <GuideTopic title="สัญญาเช่า">
      <p>ถ้างานต้องมีสัญญา ไปที่ <b>สัญญาเช่า</b> แล้วกด "สร้างสัญญา" หลังบันทึกให้เปิดรายการ กด "เปิดใช้งาน" แล้วกรอกชื่อผู้ยอมรับเมื่อลูกค้าเซ็นกลับมา</p>
      <GuideFigure name="30-contract" alt="ฟอร์มสร้างสัญญา" :width="1074" :height="1046" side>
        <GuideSteps>
          <li>เลขที่สัญญา</li>
          <li>โปรเจกต์</li>
          <li>ยอดรวมตามใบเสนอราคา</li>
          <li>เงินประกันที่ต้องคืนหลังรับของครบ</li>
        </GuideSteps>
      </GuideFigure>
    </GuideTopic>
  </GuideSection>
</template>
