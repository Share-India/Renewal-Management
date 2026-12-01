package com.insurance.renewal.repository;

import com.insurance.renewal.entity.PolicyEndorsement;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface PolicyEndorsementRepository extends JpaRepository<PolicyEndorsement, Long> {

    List<PolicyEndorsement> findByPolicyIdOrderByCreatedAtDescIdDesc(Long policyId);

    List<PolicyEndorsement> findByPolicyIdOrderByCreatedAtAscIdAsc(Long policyId);

    void deleteByPolicyId(Long policyId);

    @Query("SELECT e.policyId, COUNT(e) FROM PolicyEndorsement e WHERE e.policyId IN :policyIds GROUP BY e.policyId")
    List<Object[]> countByPolicyIdIn(@Param("policyIds") List<Long> policyIds);
}
