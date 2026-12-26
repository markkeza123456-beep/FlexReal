<?php
declare(strict_types=1);

/** Insert the supplied school structures into an empty curriculum catalog. Caller owns the transaction. */
function seedTup2568(PDO $conn): array
{
    $plans = json_decode(file_get_contents(__DIR__ . '/tup_upper_secondary_2568.json'), true, 512, JSON_THROW_ON_ERROR);
    $variants = [];
    foreach ($plans as $plan) {
        foreach ($plan['courses'] as $course) {
            $key = json_encode([$course['name'], $course['credits']], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
            $variants[$course['code']][$key] = true;
        }
    }
    $catalog = [];
    $links = [];
    $insertPlan = $conn->prepare("INSERT INTO public.curricula (code,name,level,total_credits,status,is_template,source_reference,structure_data) VALUES (?,?,'ม.ปลาย',?,'active',true,?,?::jsonb) RETURNING curriculum_id");
    foreach ($plans as $plan) {
        $structure = [
            'semester_totals' => $plan['semester_totals'],
            'elective_slots' => $plan['elective_slots'],
            'source' => 'โครงสร้างหลักสูตรโรงเรียนเตรียมอุดมศึกษาพัฒนาการ 2561 (ปรับปรุง 2568)',
        ];
        $insertPlan->execute(['TUP2568-' . $plan['id'], $plan['title'], array_sum($plan['semester_totals']), $structure['source'], json_encode($structure, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)]);
        $id = $insertPlan->fetchColumn();
        foreach ($plan['courses'] as $course) {
            $variant = json_encode([$course['name'], $course['credits']], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
            $code = $course['code'] . (count($variants[$course['code']]) > 1 ? '~' . substr(hash('sha256', $variant), 0, 10) : '');
            $catalog[$code] = [$code, $course['code'], $course['name'], $course['credits'], $course['category'], $course['type'] === 'required' ? 'compulsory' : 'elective', 'draft'];
            $links[] = [$id, $code, $course['type'], count($links) + 1, json_encode($course['semesters'], JSON_THROW_ON_ERROR), $course['category'], $course['choice_group'] ?? null];
        }
    }
    $courseIds = [];
    foreach (array_chunk(array_values($catalog), 150) as $batch) {
        $sql = 'INSERT INTO public.courses (code,official_code,name,credits,learning_strand,subject_type,status) VALUES ' . implode(',', array_fill(0, count($batch), '(?,?,?,?,?,?,?)')) . ' RETURNING code,course_id';
        $stmt = $conn->prepare($sql);
        $stmt->execute(array_merge(...$batch));
        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) $courseIds[$row['code']] = $row['course_id'];
    }
    foreach (array_chunk($links, 150) as $batch) {
        $params = [];
        foreach ($batch as [$id,$code,$type,$order,$semesters,$group,$choice]) {
            array_push($params, $id,$courseIds[$code],$type,$order,$semesters,$group,$choice);
        }
        $sql = 'INSERT INTO public.curriculum_courses (curriculum_id,course_id,requirement_type,curriculum_order,semesters,course_group,choice_group) VALUES ' . implode(',', array_fill(0, count($batch), '(?,?,?,?,?::jsonb,?,?)'));
        $conn->prepare($sql)->execute($params);
    }
    return ['curricula' => count($plans), 'courses' => count($catalog), 'links' => count($links)];
}
