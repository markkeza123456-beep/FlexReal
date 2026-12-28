-- 1) Elective options and auto-enrolled elective credits by curriculum.
SELECT
    cu.curriculum_id,
    cu.code,
    cu.name,
    cu.is_template,
    cu.accepting_students,
    COUNT(cc.course_id) FILTER (WHERE cc.requirement_type = 'elective') AS elective_options,
    COALESCE(SUM(course.credits) FILTER (WHERE cc.requirement_type = 'elective'), 0) AS option_credits_total,
    COUNT(cc.course_id) FILTER (WHERE cc.requirement_type = 'elective' AND cc.auto_enroll) AS auto_enrolled_electives,
    COALESCE(SUM(course.credits) FILTER (WHERE cc.requirement_type = 'elective' AND cc.auto_enroll), 0) AS auto_enrolled_elective_credits
FROM public.curricula cu
LEFT JOIN public.curriculum_courses cc ON cc.curriculum_id = cu.curriculum_id
LEFT JOIN public.courses course ON course.course_id = cc.course_id
GROUP BY cu.curriculum_id, cu.code, cu.name, cu.is_template, cu.accepting_students
ORDER BY cu.code, cu.curriculum_id;

-- 2) Courses tagged elective in the catalog but not mapped as elective in any curriculum.
SELECT course.course_id, course.code, course.name, course.credits, course.status
FROM public.courses course
WHERE LOWER(TRIM(COALESCE(course.subject_type, ''))) IN ('elective', 'optional', 'เลือก', 'วิชาเลือก')
  AND NOT EXISTS (
      SELECT 1
      FROM public.curriculum_courses cc
      WHERE cc.course_id = course.course_id AND cc.requirement_type = 'elective'
  )
ORDER BY course.code, course.course_id;
