import type { EmployeeAvailability } from "@/service/appointment";
import { initialsOf } from "@/utils/appointment";

const AVATAR_COLORS = [
  { bg: "#F3E3D6", fg: "#6B3A1E" },
  { bg: "#E1E8F3", fg: "#27415F" },
  { bg: "#F1E1E6", fg: "#6A2B3E" },
  { bg: "#E3EEE9", fg: "#1F4238" },
];

const Avatar = ({
  employee,
  index,
  size,
}: {
  employee: EmployeeAvailability;
  index: number;
  size: number;
}) => {
  const color = AVATAR_COLORS[index % AVATAR_COLORS.length];
  return employee.avatarUrl ? (
    <img
      src={employee.avatarUrl}
      alt=""
      className="rounded-full object-cover shrink-0"
      style={{ width: size, height: size }}
    />
  ) : (
    <span
      aria-hidden="true"
      className="rounded-full inline-flex items-center justify-center font-semibold shrink-0"
      style={{
        width: size,
        height: size,
        background: color.bg,
        color: color.fg,
        fontSize: size * 0.36,
      }}
    >
      {initialsOf(employee.fullName)}
    </span>
  );
};

export default Avatar;
