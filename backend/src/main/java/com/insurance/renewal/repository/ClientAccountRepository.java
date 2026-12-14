package com.insurance.renewal.repository;

import com.insurance.renewal.entity.ClientAccount;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ClientAccountRepository extends JpaRepository<ClientAccount, Long> {

    Optional<ClientAccount> findByLoginIdIgnoreCase(String loginId);

    boolean existsByLoginIdIgnoreCase(String loginId);

    List<ClientAccount> findByCustomerCodeIgnoreCase(String customerCode);

    List<ClientAccount> findAllByOrderByCreatedAtDesc();
}
