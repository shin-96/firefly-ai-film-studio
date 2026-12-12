import { useStudio } from "./store";

const labels: Record<string, string> = {
  "Extreme Wide Shot": "Toàn cảnh rất rộng",
  "Wide Shot": "Toàn cảnh",
  "Full Shot": "Toàn thân",
  "Medium Full Shot": "Trung cảnh rộng",
  "Medium Shot": "Trung cảnh",
  "Medium Close-Up": "Trung cận cảnh",
  "Close-Up": "Cận cảnh",
  "Extreme Close-Up": "Đặc tả",
  Macro: "Siêu cận",
  "Insert Shot": "Cảnh chi tiết",
  "Two Shot": "Cảnh hai nhân vật",
  "Reaction Shot": "Cảnh phản ứng",
  "Over the Shoulder": "Qua vai",
  POV: "Góc nhìn nhân vật",
  "Establishing Shot": "Cảnh xác lập",
  "Dutch Angle": "Góc nghiêng",
  "Reverse Angle": "Góc ngược",
  Static: "Máy tĩnh",
  "Dolly In": "Tiến máy",
  "Dolly Out": "Lùi máy",
  "Truck Left": "Trượt trái",
  "Truck Right": "Trượt phải",
  "Pan Left": "Lia trái",
  "Pan Right": "Lia phải",
  "Tilt Up": "Ngẩng máy",
  "Tilt Down": "Cúi máy",
  Orbit: "Xoay quanh",
  Tracking: "Bám chuyển động",
  Follow: "Đi theo",
  Crane: "Nâng cần máy",
  Handheld: "Máy cầm tay",
  "Slow Push In": "Tiến chậm",
  "Rapid Push In": "Tiến nhanh",
  "Rack Focus": "Chuyển nét",
  "Whip Pan": "Lia nhanh",
  "First Person Running": "Chạy ở góc nhìn nhân vật",
  "Ground-Level Tracking": "Bám sát mặt đất",
};

export function useCameraLabel() {
  const language = useStudio((s) => s.language);
  return (value: string) =>
    language === "vi" ? labels[value] || value : value;
}
